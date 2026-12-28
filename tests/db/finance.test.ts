import { beforeAll, describe, expect, it } from 'vitest'
import type { PGlite } from '@electric-sql/pglite'
import { actAs, asSuper, createAuthUser, createDb } from './harness'

let db: PGlite
let owner: string
let intruder: string

async function one<T>(sql: string, params: unknown[] = []): Promise<T> {
  const r = await db.query<T>(sql, params)
  return r.rows[0]
}

async function balance(accountId: string): Promise<number> {
  const r = await one<{ current_balance: string }>('select current_balance from public.accounts where id = $1', [accountId])
  return Number(r.current_balance)
}

async function categoryId(name: string, type: 'income' | 'expense'): Promise<string> {
  const r = await one<{ id: string }>('select id from public.categories where name = $1 and type = $2', [name, type])
  return r.id
}

async function createAccount(name: string, type: string, initial: number, currency = 'MNT'): Promise<string> {
  const r = await one<{ id: string }>(
    'insert into public.accounts (name, type, initial_balance, currency) values ($1, $2, $3, $4) returning id',
    [name, type, initial, currency],
  )
  return r.id
}

beforeAll(async () => {
  db = await createDb()
  owner = await createAuthUser(db, 'owner@example.com')

  // A second account can only exist if someone bypasses the owner lock; create one
  // with triggers disabled to prove RLS isolates users anyway.
  await asSuper(db)
  await db.exec(`set session_replication_role = replica`)
  const r = await db.query<{ id: string }>(`insert into auth.users (email) values ('intruder@example.com') returning id`)
  intruder = r.rows[0].id
  await db.exec(`set session_replication_role = origin`)
})

describe('first-user setup', () => {
  it('makes the first user the owner and seeds default categories', async () => {
    await actAs(db, owner)
    const own = await db.query('select * from public.app_owner')
    expect(own.rows).toHaveLength(1)
    const cats = await db.query<{ type: string }>('select type from public.categories')
    expect(cats.rows.filter((c) => c.type === 'income')).toHaveLength(5)
    expect(cats.rows.filter((c) => c.type === 'expense')).toHaveLength(9)
  })

  it('rejects any further sign-up at the database level', async () => {
    await expect(createAuthUser(db, 'second@example.com')).rejects.toThrow(/нэг эзэмшигчтэй/)
  })
})

describe('accounts & transactions', () => {
  let cash: string
  let bank: string
  let food: string
  let salary: string

  beforeAll(async () => {
    await actAs(db, owner)
    cash = await createAccount('Бэлэн', 'cash', 100_000)
    bank = await createAccount('Хаан банк', 'bank', 1_000_000)
    food = await categoryId('Хоол хүнс', 'expense')
    salary = await categoryId('Цалин', 'income')
  })

  it('starts current balance at the initial balance', async () => {
    expect(await balance(cash)).toBe(100_000)
    expect(await balance(bank)).toBe(1_000_000)
  })

  it('does not let clients write current_balance directly', async () => {
    await expect(db.query('update public.accounts set current_balance = 999 where id = $1', [cash])).rejects.toThrow(/permission denied/)
  })

  it('applies income, expense, edit and delete to balances', async () => {
    const inc = await one<{ id: string }>(
      `insert into public.transactions (type, amount, category_id, account_id) values ('income', 2500000.50, $1, $2) returning id`,
      [salary, bank],
    )
    expect(await balance(bank)).toBe(3_500_000.5)

    const exp = await one<{ id: string }>(
      `insert into public.transactions (type, amount, category_id, account_id) values ('expense', 45000, $1, $2) returning id`,
      [food, cash],
    )
    expect(await balance(cash)).toBe(55_000)

    // edit amount and move it to another account
    await db.query('update public.transactions set amount = 50000, account_id = $1 where id = $2', [bank, exp.id])
    expect(await balance(cash)).toBe(100_000)
    expect(await balance(bank)).toBe(3_450_000.5)

    // change type income → expense is rejected because the category type mismatches
    await expect(db.query(`update public.transactions set type = 'expense' where id = $1`, [inc.id])).rejects.toThrow(/Ангиллын төрөл/)

    await db.query('delete from public.transactions where id = $1', [inc.id])
    expect(await balance(bank)).toBe(950_000)
    await db.query('delete from public.transactions where id = $1', [exp.id])
    expect(await balance(bank)).toBe(1_000_000)
  })

  it('moves money on transfer without touching income/expense reports', async () => {
    const t = await one<{ id: string }>(
      `insert into public.transactions (type, amount, account_id, destination_account_id, transaction_date)
       values ('transfer', 30000, $1, $2, '2026-12-10') returning id`,
      [bank, cash],
    )
    expect(await balance(bank)).toBe(970_000)
    expect(await balance(cash)).toBe(130_000)

    const rep = await db.query<{ income: string; expense: string }>(
      `select income, expense from public.report_summary('2026-12-01', '2026-12-31', 'month')`,
    )
    expect(Number(rep.rows[0].income)).toBe(0)
    expect(Number(rep.rows[0].expense)).toBe(0)

    // swap direction on edit
    await db.query('update public.transactions set account_id = $1, destination_account_id = $2 where id = $3', [cash, bank, t.id])
    expect(await balance(bank)).toBe(1_030_000)
    expect(await balance(cash)).toBe(70_000)
    await db.query('delete from public.transactions where id = $1', [t.id])
    expect(await balance(bank)).toBe(1_000_000)
    expect(await balance(cash)).toBe(100_000)
  })

  it('rejects malformed transfers and non-positive amounts', async () => {
    await expect(
      db.query(`insert into public.transactions (type, amount, account_id, destination_account_id) values ('transfer', 1, $1, $1)`, [cash]),
    ).rejects.toThrow()
    await expect(db.query(`insert into public.transactions (type, amount, account_id) values ('transfer', 1, $1)`, [cash])).rejects.toThrow()
    await expect(db.query(`insert into public.transactions (type, amount, account_id) values ('expense', 0, $1)`, [cash])).rejects.toThrow()
    await expect(db.query(`insert into public.transactions (type, amount, account_id) values ('expense', -5, $1)`, [cash])).rejects.toThrow()
    const usd = await createAccount('USD данс', 'bank', 100, 'USD')
    await expect(
      db.query(`insert into public.transactions (type, amount, account_id, destination_account_id) values ('transfer', 1, $1, $2)`, [usd, cash]),
    ).rejects.toThrow(/валют/)
  })

  it('shifts current balance when the initial balance is edited', async () => {
    await db.query(`insert into public.transactions (type, amount, account_id) values ('expense', 10000, $1)`, [cash])
    expect(await balance(cash)).toBe(90_000)
    await db.query('update public.accounts set initial_balance = 200000 where id = $1', [cash])
    expect(await balance(cash)).toBe(190_000)
  })

  it('refuses to delete an account that has transactions', async () => {
    await expect(db.query('delete from public.accounts where id = $1', [cash])).rejects.toThrow()
  })

  it('reports income/expense per month and per category', async () => {
    await db.query(`insert into public.transactions (type, amount, category_id, account_id, transaction_date) values ('income', 3000000, $1, $2, '2026-11-05')`, [salary, bank])
    await db.query(`insert into public.transactions (type, amount, category_id, account_id, transaction_date) values ('expense', 120000, $1, $2, '2026-11-06')`, [food, bank])
    const rows = await db.query<{ period: string; income: string; expense: string; net: string }>(
      `select period::text, income, expense, net from public.report_summary('2026-10-01', '2026-11-30', 'month')`,
    )
    expect(rows.rows.map((r) => r.period)).toEqual(['2026-10-01', '2026-11-01'])
    expect(Number(rows.rows[1].income)).toBe(3_000_000)
    expect(Number(rows.rows[1].expense)).toBe(120_000)
    expect(Number(rows.rows[1].net)).toBe(2_880_000)

    const cats = await db.query<{ category_name: string; total: string }>(
      `select category_name, total from public.report_category_breakdown('2026-11-01', '2026-11-30', 'expense')`,
    )
    expect(cats.rows[0]).toMatchObject({ category_name: 'Хоол хүнс' })
    expect(Number(cats.rows[0].total)).toBe(120_000)
  })

  it('computes budget progress', async () => {
    await db.query(`insert into public.budgets (month, category_id, amount) values ('2026-11-01', $1, 500000)`, [food])
    await db.query(`insert into public.budgets (month, amount) values ('2026-11-01', 2000000)`)
    const b = await db.query<{ category_name: string; amount: string; spent: string }>(`select category_name, amount, spent from public.budget_progress('2026-11-15')`)
    expect(b.rows).toHaveLength(2)
    const foodRow = b.rows.find((r) => r.category_name === 'Хоол хүнс')!
    expect(Number(foodRow.spent)).toBe(120_000)
    await expect(db.query(`insert into public.budgets (month, category_id, amount) values ('2026-11-01', $1, 1)`, [salary])).rejects.toThrow(/зарлагын/)
    await expect(db.query(`insert into public.budgets (month, category_id, amount) values ('2026-11-01', $1, 1)`, [food])).rejects.toThrow()
    expect(await one<{ n: number }>(`select public.copy_budgets('2026-11-01', '2026-12-01') as n`)).toEqual({ n: 2 })
    expect(await one<{ n: number }>(`select public.copy_budgets('2026-11-01', '2026-12-01') as n`)).toEqual({ n: 0 })
  })

  it('recalculate_balances finds nothing to fix', async () => {
    expect(await one<{ n: number }>('select public.recalculate_balances() as n')).toEqual({ n: 0 })
  })
})

describe('savings goals', () => {
  let bank: string
  let savingsAcc: string
  let goal: string

  beforeAll(async () => {
    await actAs(db, owner)
    bank = (await one<{ id: string }>(`select id from public.accounts where name = 'Хаан банк'`)).id
    savingsAcc = await createAccount('Хадгаламж', 'savings', 0)
    goal = (
      await one<{ id: string }>(
        `insert into public.savings_goals (name, target_amount, account_id) values ('Байр авах', 1000000, $1) returning id`,
        [savingsAcc],
      )
    ).id
  })

  it('contribution creates a transfer, not income/expense, and updates the goal', async () => {
    const bankBefore = await balance(bank)
    const repBefore = await one<{ income: string; expense: string }>(
      `select sum(income) as income, sum(expense) as expense from public.report_summary(current_date - 1, current_date + 1, 'day')`,
    )
    await db.query(`select public.add_savings_entry($1, 400000, null, $2, 'Анхны хуримтлал')`, [goal, bank])
    expect(await balance(bank)).toBe(bankBefore - 400_000)
    expect(await balance(savingsAcc)).toBe(400_000)
    const g = await one<{ current_amount: string; status: string }>('select current_amount, status from public.savings_goals where id = $1', [goal])
    expect(Number(g.current_amount)).toBe(400_000)
    expect(g.status).toBe('active')
    const repAfter = await one<{ income: string; expense: string }>(
      `select sum(income) as income, sum(expense) as expense from public.report_summary(current_date - 1, current_date + 1, 'day')`,
    )
    expect(repAfter).toEqual(repBefore)
  })

  it('earmark contribution without an account changes no balances', async () => {
    const before = await balance(savingsAcc)
    await db.query(`select public.add_savings_entry($1, 100000)`, [goal])
    expect(await balance(savingsAcc)).toBe(before)
    const g = await one<{ current_amount: string }>('select current_amount from public.savings_goals where id = $1', [goal])
    expect(Number(g.current_amount)).toBe(500_000)
  })

  it('completes the goal when the target is reached', async () => {
    await db.query(`select public.add_savings_entry($1, 500000, null, $2)`, [goal, bank])
    const g = await one<{ status: string }>('select status from public.savings_goals where id = $1', [goal])
    expect(g.status).toBe('completed')
  })

  it('reversal keeps an audit trail and compensates balances', async () => {
    const entry = await one<{ id: string; transaction_id: string }>(
      `select id, transaction_id from public.savings_entries where goal_id = $1 and amount = 500000`,
      [goal],
    )
    const bankBefore = await balance(bank)
    await expect(db.query('delete from public.transactions where id = $1', [entry.transaction_id])).rejects.toThrow(/хуримтлал/)
    await expect(db.query('delete from public.savings_entries where id = $1', [entry.id])).rejects.toThrow(/permission denied/)
    await expect(db.query(`insert into public.savings_entries (goal_id, entry_type, amount) values ($1, 'contribution', 5)`, [goal])).rejects.toThrow(/permission denied/)

    await db.query(`select public.reverse_savings_entry($1, 'Алдаатай')`, [entry.id])
    expect(await balance(bank)).toBe(bankBefore + 500_000)
    const g = await one<{ current_amount: string; status: string }>('select current_amount, status from public.savings_goals where id = $1', [goal])
    expect(Number(g.current_amount)).toBe(500_000)
    expect(g.status).toBe('active')
    const all = await db.query('select * from public.savings_entries where goal_id = $1', [goal])
    expect(all.rows).toHaveLength(4)
    await expect(db.query(`select public.reverse_savings_entry($1)`, [entry.id])).rejects.toThrow(/аль хэдийн/)
  })

  it('cannot withdraw more than saved', async () => {
    await expect(db.query(`select public.add_savings_entry($1, -600000)`, [goal])).rejects.toThrow(/их мөнгө/)
    await db.query(`select public.add_savings_entry($1, -100000, null, $2)`, [goal, bank])
    const g = await one<{ current_amount: string }>('select current_amount from public.savings_goals where id = $1', [goal])
    expect(Number(g.current_amount)).toBe(400_000)
  })

  it('clients cannot set current_amount directly', async () => {
    await expect(db.query('update public.savings_goals set current_amount = 1 where id = $1', [goal])).rejects.toThrow(/permission denied/)
  })
})

describe('recurring transactions', () => {
  it('generates due occurrences once, clamping month-end dates', async () => {
    await actAs(db, owner)
    const bank = (await one<{ id: string }>(`select id from public.accounts where name = 'Хаан банк'`)).id
    const housing = await categoryId('Орон сууц', 'expense')
    const before = await balance(bank)
    const rec = await one<{ id: string }>(
      `insert into public.recurring_transactions (type, amount, category_id, account_id, frequency, start_date, next_run_date, anchor_day, end_date)
       values ('expense', 1000, $1, $2, 'monthly', '2026-01-31', '2026-01-31', 31, '2026-04-30') returning id`,
      [housing, bank],
    )
    const n = await one<{ n: number }>(`select public.process_recurring_transactions('2026-12-28') as n`)
    expect(n.n).toBe(4)
    const dates = await db.query<{ d: string }>(`select transaction_date::text as d from public.transactions where recurring_id = $1 order by 1`, [rec.id])
    expect(dates.rows.map((r) => r.d)).toEqual(['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30'])
    expect(await balance(bank)).toBe(before - 4000)
    const again = await one<{ n: number }>(`select public.process_recurring_transactions('2026-12-28') as n`)
    expect(again.n).toBe(0)
    const r = await one<{ is_active: boolean }>('select is_active from public.recurring_transactions where id = $1', [rec.id])
    expect(r.is_active).toBe(false)
  })
})

describe('personal goals', () => {
  it('derives progress and status from subtasks', async () => {
    await actAs(db, owner)
    const g = await one<{ id: string }>(`insert into public.goals (title, period) values ('Англи хэл', 'yearly') returning id`)
    const s1 = await one<{ id: string }>(`insert into public.goal_subtasks (goal_id, title) values ($1, 'A') returning id`, [g.id])
    await db.query(`insert into public.goal_subtasks (goal_id, title) values ($1, 'B')`, [g.id])
    await db.query('update public.goal_subtasks set is_done = true where id = $1', [s1.id])
    let row = await one<{ progress: number; status: string }>('select progress, status from public.goals where id = $1', [g.id])
    expect(row).toEqual({ progress: 50, status: 'in_progress' })
    await db.query('update public.goal_subtasks set is_done = true where goal_id = $1', [g.id])
    row = await one<{ progress: number; status: string }>('select progress, status from public.goals where id = $1', [g.id])
    expect(row).toEqual({ progress: 100, status: 'completed' })
  })
})

describe('row level security', () => {
  it('another user sees and changes nothing of the owner', async () => {
    await actAs(db, intruder)
    for (const t of ['accounts', 'categories', 'transactions', 'savings_goals', 'savings_entries', 'budgets', 'goals', 'goal_subtasks', 'recurring_transactions', 'profiles', 'app_owner']) {
      const r = await db.query(`select count(*)::int as n from public.${t}`)
      expect(r.rows[0], t).toEqual({ n: 0 })
    }
    const upd = await db.query(`update public.accounts set name = 'hacked'`)
    expect(upd.affectedRows).toBe(0)
    const del = await db.query(`delete from public.transactions`)
    expect(del.affectedRows).toBe(0)
  })

  it('cannot attach own rows to the owner’s accounts or impersonate the owner', async () => {
    await actAs(db, owner)
    const ownerAccount = (await one<{ id: string }>(`select id from public.accounts limit 1`)).id
    await actAs(db, intruder)
    await expect(db.query(`insert into public.transactions (type, amount, account_id) values ('expense', 1, $1)`, [ownerAccount])).rejects.toThrow()
    await expect(db.query(`insert into public.notes (user_id, title) values ($1, 'x')`, [owner])).rejects.toThrow(/row-level security/)
  })

  it('RPCs only act on the caller’s data', async () => {
    await actAs(db, owner)
    const goal = (await one<{ id: string }>(`select id from public.savings_goals limit 1`)).id
    await actAs(db, intruder)
    await expect(db.query(`select public.add_savings_entry($1, 100)`, [goal])).rejects.toThrow(/олдсонгүй/)
    const rep = await db.query<{ income: string }>(`select income from public.report_summary('2026-01-01', '2026-12-31', 'year')`)
    expect(Number(rep.rows[0].income)).toBe(0)
  })

  it('anonymous callers get nothing', async () => {
    await actAs(db, null)
    await expect(db.query('select * from public.accounts')).rejects.toThrow(/permission denied/)
    await expect(db.query(`select public.recalculate_balances()`)).rejects.toThrow(/permission denied/)
  })
})

describe('backup restore', () => {
  it('round-trips data and rebuilds balances atomically', async () => {
    await actAs(db, owner)
    const tables = ['accounts', 'categories', 'recurring_transactions', 'transactions', 'savings_goals', 'savings_entries', 'budgets', 'goals', 'goal_subtasks', 'tasks', 'reminders', 'habits', 'habit_logs', 'notes']
    const backup: Record<string, unknown> = { format: 'my-life-backup', version: 1, profile: { full_name: 'Тест' } }
    for (const t of tables) backup[t] = (await db.query(`select * from public.${t}`)).rows
    const before = (await db.query<{ id: string; current_balance: string }>('select id, current_balance from public.accounts order by id')).rows
    const goalsBefore = (await db.query<{ id: string; current_amount: string }>('select id, current_amount from public.savings_goals order by id')).rows

    // mess things up, then restore
    await db.query(`insert into public.notes (title) values ('устгагдах')`)
    const counts = await one<{ r: Record<string, number> }>(`select public.import_backup($1::jsonb) as r`, [JSON.stringify(backup)])
    expect(counts.r.transactions).toBe((backup.transactions as unknown[]).length)

    const after = (await db.query<{ id: string; current_balance: string }>('select id, current_balance from public.accounts order by id')).rows
    expect(after).toEqual(before)
    const goalsAfter = (await db.query<{ id: string; current_amount: string }>('select id, current_amount from public.savings_goals order by id')).rows
    expect(goalsAfter).toEqual(goalsBefore)
    const notes = await db.query(`select * from public.notes where title = 'устгагдах'`)
    expect(notes.rows).toHaveLength(0)
  })

  it('rejects unknown formats without changing anything', async () => {
    await actAs(db, owner)
    const n = (await db.query<{ n: number }>('select count(*)::int as n from public.transactions')).rows[0].n
    await expect(db.query(`select public.import_backup('{"format":"other"}'::jsonb)`)).rejects.toThrow(/формат/)
    expect((await db.query<{ n: number }>('select count(*)::int as n from public.transactions')).rows[0].n).toBe(n)
  })
})

describe('owner removal (runs last)', () => {
  it('deleting the owner auth user cascades cleanly and frees the owner slot', async () => {
    await asSuper(db)
    const before = await db.query<{ n: number }>('select count(*)::int as n from public.savings_entries where transaction_id is not null')
    expect(before.rows[0].n).toBeGreaterThan(0)
    await db.query('delete from auth.users where id = $1', [owner])
    for (const t of ['accounts', 'transactions', 'savings_entries', 'app_owner', 'profiles']) {
      const r = await db.query<{ n: number }>(`select count(*)::int as n from public.${t} where user_id = $1`, [owner])
      expect(r.rows[0].n, t).toBe(0)
    }
    const next = await createAuthUser(db, 'new-owner@example.com')
    await actAs(db, next)
    expect((await db.query('select * from public.app_owner')).rows).toHaveLength(1)
  })
})
