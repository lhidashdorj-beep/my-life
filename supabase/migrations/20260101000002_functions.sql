-- =====================================================================
-- MY LIFE — 2. RPC functions (atomic multi-step operations & reports)
--
-- Every public function either runs as SECURITY INVOKER (so RLS applies),
-- or — when it must touch protected columns — as SECURITY DEFINER with an
-- explicit auth.uid() ownership check on every row it reads or writes.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------
create or replace function private.require_uid()
returns uuid language plpgsql stable set search_path = '' as $$
declare v uuid := auth.uid();
begin
  if v is null then
    raise exception 'Нэвтрэх шаардлагатай.' using errcode = '42501';
  end if;
  return v;
end $$;

create or replace function private.next_occurrence(p_date date, p_freq text, p_n int, p_anchor int)
returns date language plpgsql immutable set search_path = '' as $$
declare
  v_month_start date;
  v_last int;
begin
  if p_freq = 'daily' then
    return p_date + p_n;
  elsif p_freq = 'weekly' then
    return p_date + 7 * p_n;
  elsif p_freq = 'monthly' then
    v_month_start := (date_trunc('month', p_date) + make_interval(months => p_n))::date;
    v_last := extract(day from (v_month_start + interval '1 month' - interval '1 day'))::int;
    return v_month_start + (least(p_anchor, v_last) - 1);
  elsif p_freq = 'yearly' then
    return (p_date + make_interval(years => p_n))::date;
  end if;
  raise exception 'Буруу давтамж: %', p_freq using errcode = '22023';
end $$;

-- ---------------------------------------------------------------------
-- Savings: add a contribution / withdrawal atomically.
--   p_amount > 0 → contribution, p_amount < 0 → withdrawal.
--   If the goal is linked to a savings account and p_account_id is given,
--   a TRANSFER transaction is created between the two accounts in the same
--   DB transaction. Transfers are never counted as income or expense.
--   Without an account the entry is an earmark only (no balance change).
-- ---------------------------------------------------------------------
create or replace function public.add_savings_entry(
  p_goal_id uuid,
  p_amount numeric,
  p_entry_date date default null,
  p_account_id uuid default null,
  p_note text default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := private.require_uid();
  v_goal public.savings_goals;
  v_tx uuid;
  v_entry uuid;
  v_amount numeric(18, 2);
  v_date date := coalesce(p_entry_date, current_date);
begin
  if p_amount is null or round(p_amount, 2) = 0 or abs(p_amount) >= 1e16 then
    raise exception 'Дүн буруу байна.' using errcode = '22023';
  end if;
  v_amount := round(p_amount, 2);
  if char_length(coalesce(p_note, '')) > 500 then
    raise exception 'Тэмдэглэл хэт урт байна.' using errcode = '22023';
  end if;

  select * into v_goal from public.savings_goals
   where id = p_goal_id and user_id = v_uid
   for update;
  if not found then
    raise exception 'Хуримтлалын зорилго олдсонгүй.' using errcode = 'P0002';
  end if;

  if v_goal.current_amount + v_amount < 0 then
    raise exception 'Хуримтлагдсан дүнгээс их мөнгө гаргах боломжгүй.' using errcode = '22023';
  end if;

  if p_account_id is not null then
    if v_goal.account_id is null then
      raise exception 'Энэ зорилгод хадгаламжийн данс холбогдоогүй байна.' using errcode = '22023';
    end if;
    if p_account_id = v_goal.account_id then
      raise exception 'Эх данс ба хадгаламжийн данс ижил байж болохгүй.' using errcode = '22023';
    end if;
    if not exists (select 1 from public.accounts a where a.id = p_account_id and a.user_id = v_uid) then
      raise exception 'Данс олдсонгүй.' using errcode = 'P0002';
    end if;

    insert into public.transactions (user_id, type, amount, account_id, destination_account_id, transaction_date, description)
    values (
      v_uid, 'transfer', abs(v_amount),
      case when v_amount > 0 then p_account_id else v_goal.account_id end,
      case when v_amount > 0 then v_goal.account_id else p_account_id end,
      v_date,
      left(case when v_amount > 0 then 'Хуримтлал: ' else 'Хуримтлалаас гаргасан: ' end || v_goal.name, 200)
    )
    returning id into v_tx;
  end if;

  insert into public.savings_entries (user_id, goal_id, entry_type, amount, entry_date, note, account_id, transaction_id)
  values (
    v_uid, p_goal_id,
    case when v_amount > 0 then 'contribution' else 'withdrawal' end,
    v_amount, v_date, nullif(btrim(coalesce(p_note, '')), ''), p_account_id, v_tx
  )
  returning id into v_entry;

  return v_entry;
end $$;

-- ---------------------------------------------------------------------
-- Savings: reverse an entry. Nothing is deleted — a compensating entry
-- (and, if needed, a compensating transfer) is recorded for audit.
-- ---------------------------------------------------------------------
create or replace function public.reverse_savings_entry(p_entry_id uuid, p_reason text default null)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := private.require_uid();
  v_entry public.savings_entries;
  v_goal public.savings_goals;
  v_orig public.transactions;
  v_tx uuid;
  v_new uuid;
begin
  if char_length(coalesce(p_reason, '')) > 500 then
    raise exception 'Шалтгаан хэт урт байна.' using errcode = '22023';
  end if;

  select * into v_entry from public.savings_entries where id = p_entry_id and user_id = v_uid;
  if not found then
    raise exception 'Бүртгэл олдсонгүй.' using errcode = 'P0002';
  end if;
  if v_entry.entry_type = 'reversal' then
    raise exception 'Буцаалтыг дахин буцаах боломжгүй.' using errcode = '22023';
  end if;
  if exists (select 1 from public.savings_entries where reverses_entry_id = p_entry_id) then
    raise exception 'Энэ бүртгэл аль хэдийн буцаагдсан.' using errcode = '23505';
  end if;

  select * into v_goal from public.savings_goals where id = v_entry.goal_id and user_id = v_uid for update;
  if v_goal.current_amount - v_entry.amount < 0 then
    raise exception 'Буцаалт хийвэл хуримтлал сөрөг болно.' using errcode = '22023';
  end if;

  if v_entry.transaction_id is not null then
    select * into v_orig from public.transactions where id = v_entry.transaction_id and user_id = v_uid;
    if found then
      insert into public.transactions (user_id, type, amount, account_id, destination_account_id, transaction_date, description)
      values (v_uid, 'transfer', v_orig.amount, v_orig.destination_account_id, v_orig.account_id, current_date,
              left('Буцаалт: ' || coalesce(v_orig.description, v_goal.name), 200))
      returning id into v_tx;
    end if;
  end if;

  insert into public.savings_entries (user_id, goal_id, entry_type, amount, entry_date, note, account_id, transaction_id, reverses_entry_id)
  values (v_uid, v_entry.goal_id, 'reversal', -v_entry.amount, current_date,
          nullif(btrim(coalesce(p_reason, '')), ''), v_entry.account_id, v_tx, v_entry.id)
  returning id into v_new;

  return v_new;
end $$;

-- ---------------------------------------------------------------------
-- Recurring transactions: generate every occurrence due up to p_today.
-- Idempotent (unique index on recurring_id + date) and safe to call from
-- several tabs at once (rows are locked FOR UPDATE).
-- Runs as the caller, so RLS applies to every row touched.
-- ---------------------------------------------------------------------
create or replace function public.process_recurring_transactions(p_today date default null)
returns integer
language plpgsql security invoker set search_path = '' as $$
declare
  v_uid uuid := private.require_uid();
  -- The client passes its local date (Mongolia is UTC+8); never more than one day ahead of UTC.
  v_today date := least(coalesce(p_today, current_date), current_date + 1);
  r public.recurring_transactions;
  v_next date;
  v_guard int;
  v_count int := 0;
begin
  for r in
    select * from public.recurring_transactions
     where user_id = v_uid and is_active and next_run_date <= v_today
     for update
  loop
    v_next := r.next_run_date;
    v_guard := 0;
    while v_next <= v_today and (r.end_date is null or v_next <= r.end_date) and v_guard < 500 loop
      insert into public.transactions
        (user_id, type, amount, category_id, account_id, destination_account_id, transaction_date, description, notes, recurring_id)
      values
        (v_uid, r.type, r.amount, r.category_id, r.account_id, r.destination_account_id, v_next, r.description, r.notes, r.id)
      on conflict (recurring_id, transaction_date) where recurring_id is not null do nothing;
      if found then
        v_count := v_count + 1;
      end if;
      v_next := private.next_occurrence(v_next, r.frequency, r.interval_count, r.anchor_day);
      v_guard := v_guard + 1;
    end loop;

    update public.recurring_transactions
       set next_run_date = v_next,
           is_active = (r.end_date is null or v_next <= r.end_date)
     where id = r.id;
  end loop;
  return v_count;
end $$;

-- ---------------------------------------------------------------------
-- Integrity repair: recompute every balance from the source records.
-- Returns how many rows were corrected (normally 0).
-- ---------------------------------------------------------------------
create or replace function public.recalculate_balances()
returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := private.require_uid();
  v_acc int;
  v_sav int;
begin
  with calc as (
    select a.id,
           a.initial_balance + coalesce((
             select sum(case
                          when t.type = 'income' then t.amount
                          when t.type = 'expense' then -t.amount
                          when t.type = 'transfer' and t.account_id = a.id then -t.amount
                          else t.amount
                        end)
               from public.transactions t
              where t.user_id = v_uid and (t.account_id = a.id or t.destination_account_id = a.id)
           ), 0) as bal
      from public.accounts a
     where a.user_id = v_uid
  )
  update public.accounts a set current_balance = c.bal
    from calc c
   where a.id = c.id and a.current_balance <> c.bal;
  get diagnostics v_acc = row_count;

  with calc as (
    select g.id, coalesce((select sum(e.amount) from public.savings_entries e where e.goal_id = g.id), 0) as amt
      from public.savings_goals g
     where g.user_id = v_uid
  )
  update public.savings_goals g set current_amount = c.amt
    from calc c
   where g.id = c.id and g.current_amount <> c.amt;
  get diagnostics v_sav = row_count;

  return v_acc + v_sav;
end $$;

-- ---------------------------------------------------------------------
-- Reports. Transfers are excluded by construction (type in income/expense).
-- Amounts are only summed within a single currency (default MNT).
-- ---------------------------------------------------------------------
create or replace function public.report_summary(
  p_start date,
  p_end date,
  p_group text default 'month',
  p_currency text default 'MNT'
) returns table (period date, income numeric, expense numeric, net numeric, tx_count bigint)
language plpgsql stable security invoker set search_path = '' as $$
declare
  v_uid uuid := private.require_uid();
begin
  if p_group not in ('day', 'week', 'month', 'year') then
    raise exception 'Буруу бүлэглэлт: %', p_group using errcode = '22023';
  end if;
  if p_start is null or p_end is null or p_end < p_start then
    raise exception 'Огнооны муж буруу.' using errcode = '22023';
  end if;
  if p_group = 'day' and p_end - p_start > 1100 then
    raise exception 'Өдрөөр бүлэглэхэд муж 3 жилээс ихгүй байна.' using errcode = '22023';
  end if;

  return query
  with series as (
    select gs::date as period
      from generate_series(date_trunc(p_group, p_start::timestamp), date_trunc(p_group, p_end::timestamp), ('1 ' || p_group)::interval) gs
  ), agg as (
    select date_trunc(p_group, t.transaction_date::timestamp)::date as period,
           coalesce(sum(t.amount) filter (where t.type = 'income'), 0) as income,
           coalesce(sum(t.amount) filter (where t.type = 'expense'), 0) as expense,
           count(*) as tx_count
      from public.transactions t
      join public.accounts a on a.id = t.account_id
     where t.user_id = v_uid
       and t.type in ('income', 'expense')
       and a.currency = p_currency
       and t.transaction_date between p_start and p_end
     group by 1
  )
  select s.period,
         coalesce(g.income, 0)::numeric,
         coalesce(g.expense, 0)::numeric,
         (coalesce(g.income, 0) - coalesce(g.expense, 0))::numeric,
         coalesce(g.tx_count, 0)::bigint
    from series s
    left join agg g on g.period = s.period
   order by s.period;
end $$;

create or replace function public.report_category_breakdown(
  p_start date,
  p_end date,
  p_type text default 'expense',
  p_currency text default 'MNT'
) returns table (category_id uuid, category_name text, color text, total numeric, tx_count bigint)
language plpgsql stable security invoker set search_path = '' as $$
declare
  v_uid uuid := private.require_uid();
begin
  if p_type not in ('income', 'expense') then
    raise exception 'Буруу төрөл: %', p_type using errcode = '22023';
  end if;
  return query
  select t.category_id,
         coalesce(c.name, 'Ангилалгүй')::text,
         coalesce(c.color, '#94a3b8')::text,
         sum(t.amount)::numeric,
         count(*)::bigint
    from public.transactions t
    join public.accounts a on a.id = t.account_id
    left join public.categories c on c.id = t.category_id
   where t.user_id = v_uid
     and t.type = p_type
     and a.currency = p_currency
     and t.transaction_date between p_start and p_end
   group by t.category_id, c.name, c.color
   order by 4 desc;
end $$;

create or replace function public.budget_progress(p_month date, p_currency text default 'MNT')
returns table (
  budget_id uuid, category_id uuid, category_name text, color text,
  amount numeric, spent numeric, alert_threshold smallint, notes text
)
language plpgsql stable security invoker set search_path = '' as $$
declare
  v_uid uuid := private.require_uid();
  v_month date := date_trunc('month', p_month)::date;
begin
  return query
  select b.id, b.category_id,
         coalesce(c.name, 'Нийт сарын төсөв')::text,
         coalesce(c.color, '#2563eb')::text,
         b.amount::numeric,
         coalesce((
           select sum(t.amount)
             from public.transactions t
             join public.accounts a on a.id = t.account_id
            where t.user_id = v_uid
              and t.type = 'expense'
              and a.currency = p_currency
              and t.transaction_date >= v_month
              and t.transaction_date < (v_month + interval '1 month')::date
              and (b.category_id is null or t.category_id = b.category_id)
         ), 0)::numeric,
         b.alert_threshold,
         b.notes
    from public.budgets b
    left join public.categories c on c.id = b.category_id
   where b.user_id = v_uid and b.month = v_month
   order by b.category_id is not null, c.sort_order nulls first, c.name;
end $$;

create or replace function public.copy_budgets(p_from_month date, p_to_month date)
returns integer
language plpgsql security invoker set search_path = '' as $$
declare
  v_uid uuid := private.require_uid();
  v_from date := date_trunc('month', p_from_month)::date;
  v_to date := date_trunc('month', p_to_month)::date;
  v_a int;
  v_b int;
begin
  if v_from = v_to then
    return 0;
  end if;
  insert into public.budgets (user_id, month, category_id, amount, alert_threshold, notes)
  select v_uid, v_to, b.category_id, b.amount, b.alert_threshold, b.notes
    from public.budgets b
   where b.user_id = v_uid and b.month = v_from and b.category_id is not null
  on conflict (user_id, month, category_id) where category_id is not null do nothing;
  get diagnostics v_a = row_count;

  insert into public.budgets (user_id, month, category_id, amount, alert_threshold, notes)
  select v_uid, v_to, null, b.amount, b.alert_threshold, b.notes
    from public.budgets b
   where b.user_id = v_uid and b.month = v_from and b.category_id is null
  on conflict (user_id, month) where category_id is null do nothing;
  get diagnostics v_b = row_count;
  return v_a + v_b;
end $$;

-- ---------------------------------------------------------------------
-- Backup restore. REPLACES all of the caller's data with the backup,
-- inside one database transaction: either everything is restored or
-- nothing changes. Balances are rebuilt from the restored transactions.
-- ---------------------------------------------------------------------
create or replace function public.import_backup(p_data jsonb)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := private.require_uid();
  v_counts jsonb := '{}'::jsonb;
  v_n int;
begin
  if p_data ->> 'format' is distinct from 'my-life-backup' or coalesce((p_data ->> 'version')::int, 0) <> 1 then
    raise exception 'Нөөц файлын формат танигдсангүй.' using errcode = '22023';
  end if;

  -- 1) wipe (children first)
  delete from public.habit_logs where user_id = v_uid;
  delete from public.habits where user_id = v_uid;
  delete from public.reminders where user_id = v_uid;
  delete from public.tasks where user_id = v_uid;
  delete from public.goal_subtasks where user_id = v_uid;
  delete from public.goals where user_id = v_uid;
  delete from public.budgets where user_id = v_uid;
  delete from public.savings_goals where user_id = v_uid;   -- cascades savings_entries
  delete from public.transactions where user_id = v_uid;
  delete from public.recurring_transactions where user_id = v_uid;
  delete from public.categories where user_id = v_uid;
  delete from public.accounts where user_id = v_uid;
  delete from public.notes where user_id = v_uid;

  -- 2) restore (parents first)
  update public.profiles p set
    full_name = coalesce(x.full_name, p.full_name),
    default_currency = coalesce(x.default_currency, p.default_currency)
  from jsonb_populate_record(null::public.profiles, coalesce(p_data -> 'profile', '{}'::jsonb)) x
  where p.user_id = v_uid;

  insert into public.accounts (id, user_id, name, type, currency, initial_balance, description, color, is_archived, sort_order, created_at, updated_at)
  select x.id, v_uid, x.name, x.type, coalesce(x.currency, 'MNT'), coalesce(x.initial_balance, 0), x.description,
         coalesce(x.color, '#2563eb'), coalesce(x.is_archived, false), coalesce(x.sort_order, 0),
         coalesce(x.created_at, now()), coalesce(x.updated_at, now())
    from jsonb_populate_recordset(null::public.accounts, coalesce(p_data -> 'accounts', '[]'::jsonb)) x;
  get diagnostics v_n = row_count; v_counts := v_counts || jsonb_build_object('accounts', v_n);

  insert into public.categories (id, user_id, name, type, color, icon, is_default, is_archived, sort_order, created_at, updated_at)
  select x.id, v_uid, x.name, x.type, coalesce(x.color, '#64748b'), x.icon, coalesce(x.is_default, false),
         coalesce(x.is_archived, false), coalesce(x.sort_order, 0), coalesce(x.created_at, now()), coalesce(x.updated_at, now())
    from jsonb_populate_recordset(null::public.categories, coalesce(p_data -> 'categories', '[]'::jsonb)) x;
  get diagnostics v_n = row_count; v_counts := v_counts || jsonb_build_object('categories', v_n);

  insert into public.recurring_transactions (id, user_id, type, amount, category_id, account_id, destination_account_id, description, notes,
                                             frequency, interval_count, start_date, end_date, next_run_date, anchor_day, is_active, created_at, updated_at)
  select x.id, v_uid, x.type, x.amount, x.category_id, x.account_id, x.destination_account_id, x.description, x.notes,
         x.frequency, coalesce(x.interval_count, 1), x.start_date, x.end_date, x.next_run_date, x.anchor_day,
         coalesce(x.is_active, true), coalesce(x.created_at, now()), coalesce(x.updated_at, now())
    from jsonb_populate_recordset(null::public.recurring_transactions, coalesce(p_data -> 'recurring_transactions', '[]'::jsonb)) x;
  get diagnostics v_n = row_count; v_counts := v_counts || jsonb_build_object('recurring_transactions', v_n);

  insert into public.transactions (id, user_id, type, amount, category_id, account_id, destination_account_id, transaction_date,
                                   description, notes, attachment_url, recurring_id, created_at, updated_at)
  select x.id, v_uid, x.type, x.amount, x.category_id, x.account_id, x.destination_account_id, x.transaction_date,
         x.description, x.notes, x.attachment_url, x.recurring_id, coalesce(x.created_at, now()), coalesce(x.updated_at, now())
    from jsonb_populate_recordset(null::public.transactions, coalesce(p_data -> 'transactions', '[]'::jsonb)) x;
  get diagnostics v_n = row_count; v_counts := v_counts || jsonb_build_object('transactions', v_n);

  insert into public.savings_goals (id, user_id, name, target_amount, start_date, target_date, description, image_path, color, account_id, status, created_at, updated_at)
  select x.id, v_uid, x.name, x.target_amount, coalesce(x.start_date, current_date), x.target_date, x.description, x.image_path,
         coalesce(x.color, '#16a34a'), x.account_id, coalesce(x.status, 'active'), coalesce(x.created_at, now()), coalesce(x.updated_at, now())
    from jsonb_populate_recordset(null::public.savings_goals, coalesce(p_data -> 'savings_goals', '[]'::jsonb)) x;
  get diagnostics v_n = row_count; v_counts := v_counts || jsonb_build_object('savings_goals', v_n);

  insert into public.savings_entries (id, user_id, goal_id, entry_type, amount, entry_date, note, account_id, transaction_id, reverses_entry_id, created_at)
  select x.id, v_uid, x.goal_id, x.entry_type, x.amount, x.entry_date, x.note, x.account_id, x.transaction_id, x.reverses_entry_id,
         coalesce(x.created_at, now())
    from jsonb_populate_recordset(null::public.savings_entries, coalesce(p_data -> 'savings_entries', '[]'::jsonb)) x
   order by (x.reverses_entry_id is not null), x.created_at;
  get diagnostics v_n = row_count; v_counts := v_counts || jsonb_build_object('savings_entries', v_n);

  insert into public.budgets (id, user_id, month, category_id, amount, alert_threshold, notes, created_at, updated_at)
  select x.id, v_uid, x.month, x.category_id, x.amount, coalesce(x.alert_threshold, 80), x.notes,
         coalesce(x.created_at, now()), coalesce(x.updated_at, now())
    from jsonb_populate_recordset(null::public.budgets, coalesce(p_data -> 'budgets', '[]'::jsonb)) x;
  get diagnostics v_n = row_count; v_counts := v_counts || jsonb_build_object('budgets', v_n);

  insert into public.goals (id, user_id, title, description, period, start_date, deadline, priority, status, progress, completed_at, created_at, updated_at)
  select x.id, v_uid, x.title, x.description, coalesce(x.period, 'monthly'), coalesce(x.start_date, current_date), x.deadline,
         coalesce(x.priority, 'medium'), coalesce(x.status, 'not_started'), coalesce(x.progress, 0), x.completed_at,
         coalesce(x.created_at, now()), coalesce(x.updated_at, now())
    from jsonb_populate_recordset(null::public.goals, coalesce(p_data -> 'goals', '[]'::jsonb)) x;
  get diagnostics v_n = row_count; v_counts := v_counts || jsonb_build_object('goals', v_n);

  insert into public.goal_subtasks (id, user_id, goal_id, title, is_done, sort_order, created_at, updated_at)
  select x.id, v_uid, x.goal_id, x.title, coalesce(x.is_done, false), coalesce(x.sort_order, 0),
         coalesce(x.created_at, now()), coalesce(x.updated_at, now())
    from jsonb_populate_recordset(null::public.goal_subtasks, coalesce(p_data -> 'goal_subtasks', '[]'::jsonb)) x;
  get diagnostics v_n = row_count; v_counts := v_counts || jsonb_build_object('goal_subtasks', v_n);

  insert into public.tasks (id, user_id, title, description, period, due_date, due_time, priority, status, goal_id, completed_at, created_at, updated_at)
  select x.id, v_uid, x.title, x.description, coalesce(x.period, 'daily'), x.due_date, x.due_time, coalesce(x.priority, 'medium'),
         coalesce(x.status, 'todo'), x.goal_id, x.completed_at, coalesce(x.created_at, now()), coalesce(x.updated_at, now())
    from jsonb_populate_recordset(null::public.tasks, coalesce(p_data -> 'tasks', '[]'::jsonb)) x;
  get diagnostics v_n = row_count; v_counts := v_counts || jsonb_build_object('tasks', v_n);

  insert into public.reminders (id, user_id, title, note, remind_at, task_id, is_dismissed, created_at, updated_at)
  select x.id, v_uid, x.title, x.note, x.remind_at, x.task_id, coalesce(x.is_dismissed, false),
         coalesce(x.created_at, now()), coalesce(x.updated_at, now())
    from jsonb_populate_recordset(null::public.reminders, coalesce(p_data -> 'reminders', '[]'::jsonb)) x;
  get diagnostics v_n = row_count; v_counts := v_counts || jsonb_build_object('reminders', v_n);

  insert into public.habits (id, user_id, name, description, color, target_per_week, is_archived, sort_order, created_at, updated_at)
  select x.id, v_uid, x.name, x.description, coalesce(x.color, '#2563eb'), coalesce(x.target_per_week, 7),
         coalesce(x.is_archived, false), coalesce(x.sort_order, 0), coalesce(x.created_at, now()), coalesce(x.updated_at, now())
    from jsonb_populate_recordset(null::public.habits, coalesce(p_data -> 'habits', '[]'::jsonb)) x;
  get diagnostics v_n = row_count; v_counts := v_counts || jsonb_build_object('habits', v_n);

  insert into public.habit_logs (id, user_id, habit_id, log_date, created_at)
  select x.id, v_uid, x.habit_id, x.log_date, coalesce(x.created_at, now())
    from jsonb_populate_recordset(null::public.habit_logs, coalesce(p_data -> 'habit_logs', '[]'::jsonb)) x;
  get diagnostics v_n = row_count; v_counts := v_counts || jsonb_build_object('habit_logs', v_n);

  insert into public.notes (id, user_id, title, content, category, is_pinned, created_at, updated_at)
  select x.id, v_uid, x.title, coalesce(x.content, ''), x.category, coalesce(x.is_pinned, false),
         coalesce(x.created_at, now()), coalesce(x.updated_at, now())
    from jsonb_populate_recordset(null::public.notes, coalesce(p_data -> 'notes', '[]'::jsonb)) x;
  get diagnostics v_n = row_count; v_counts := v_counts || jsonb_build_object('notes', v_n);

  perform public.recalculate_balances();
  return v_counts;
end $$;
