-- =====================================================================
-- MY LIFE — 1. Schema: tables, constraints, indexes, triggers
-- Target: Supabase Postgres 15+
--
-- Design notes
--  * Every user-owned table has user_id (default auth.uid()).
--  * Child rows reference parents through composite FKs (x_id, user_id)
--    → (id, user_id), so a row can never point at another user's account,
--    category, goal… even if RLS were misconfigured.
--  * Money uses numeric(18,2). Amounts on transactions are always > 0;
--    the type (income / expense / transfer) decides the sign.
--  * accounts.current_balance is maintained ONLY by triggers, inside the
--    same database transaction as the change to transactions, so it can
--    never drift. Clients have no UPDATE privilege on that column.
--  * Transfers move money between accounts and are never income/expense.
--  * Internal helpers live in schema "private", which is not exposed by
--    the Supabase Data API.
-- =====================================================================

create schema if not exists private;

-- ---------------------------------------------------------------------
-- Generic helpers
-- ---------------------------------------------------------------------
create or replace function private.tg_set_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ---------------------------------------------------------------------
-- Owner lock: this app has exactly ONE user.
-- ---------------------------------------------------------------------
create table public.app_owner (
  singleton  boolean primary key default true check (singleton),
  user_id    uuid not null unique references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.profiles (
  user_id          uuid primary key references auth.users (id) on delete cascade,
  full_name        text not null default '' check (char_length(full_name) <= 120),
  default_currency char(3) not null default 'MNT' check (default_currency ~ '^[A-Z]{3}$'),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create trigger profiles_updated_at before update on public.profiles
  for each row execute function private.tg_set_updated_at();

-- ---------------------------------------------------------------------
-- Accounts
-- ---------------------------------------------------------------------
create table public.accounts (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name            text not null check (char_length(btrim(name)) between 1 and 100),
  type            text not null check (type in ('cash', 'bank', 'savings', 'other_asset', 'liability')),
  currency        char(3) not null default 'MNT' check (currency ~ '^[A-Z]{3}$'),
  initial_balance numeric(18, 2) not null default 0,
  current_balance numeric(18, 2) not null default 0,
  description     text check (char_length(description) <= 1000),
  color           text not null default '#2563eb' check (color ~ '^#[0-9a-fA-F]{6}$'),
  is_archived     boolean not null default false,
  sort_order      integer not null default 0,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (id, user_id),
  unique (user_id, name)
);
create index accounts_user_idx on public.accounts (user_id);

-- current_balance starts at initial_balance; changing initial_balance shifts
-- current_balance by the same delta; currency is frozen once used.
create or replace function private.tg_accounts_balance_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.current_balance := new.initial_balance;
  else
    if new.initial_balance <> old.initial_balance then
      new.current_balance := new.current_balance + (new.initial_balance - old.initial_balance);
    end if;
    if new.currency <> old.currency and exists (
      select 1 from public.transactions t
      where t.account_id = old.id or t.destination_account_id = old.id
    ) then
      raise exception 'Гүйлгээтэй дансны валютыг өөрчлөх боломжгүй.' using errcode = '22023';
    end if;
  end if;
  return new;
end $$;
create trigger accounts_balance_guard before insert or update on public.accounts
  for each row execute function private.tg_accounts_balance_guard();
create trigger accounts_updated_at before update on public.accounts
  for each row execute function private.tg_set_updated_at();

-- ---------------------------------------------------------------------
-- Categories
-- ---------------------------------------------------------------------
create table public.categories (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name        text not null check (char_length(btrim(name)) between 1 and 60),
  type        text not null check (type in ('income', 'expense')),
  color       text not null default '#64748b' check (color ~ '^#[0-9a-fA-F]{6}$'),
  icon        text check (char_length(icon) <= 40),
  is_default  boolean not null default false,
  is_archived boolean not null default false,
  sort_order  integer not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (id, user_id),
  unique (user_id, type, name)
);
create index categories_user_type_idx on public.categories (user_id, type);
create trigger categories_updated_at before update on public.categories
  for each row execute function private.tg_set_updated_at();

-- ---------------------------------------------------------------------
-- Recurring transaction templates
-- ---------------------------------------------------------------------
create table public.recurring_transactions (
  id                     uuid primary key default gen_random_uuid(),
  user_id                uuid not null default auth.uid() references auth.users (id) on delete cascade,
  type                   text not null check (type in ('income', 'expense', 'transfer')),
  amount                 numeric(18, 2) not null check (amount > 0),
  category_id            uuid,
  account_id             uuid not null,
  destination_account_id uuid,
  description            text check (char_length(description) <= 200),
  notes                  text check (char_length(notes) <= 2000),
  frequency              text not null check (frequency in ('daily', 'weekly', 'monthly', 'yearly')),
  interval_count         integer not null default 1 check (interval_count between 1 and 365),
  start_date             date not null,
  end_date               date,
  next_run_date          date not null,
  anchor_day             smallint not null check (anchor_day between 1 and 31),
  is_active              boolean not null default true,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now(),
  unique (id, user_id),
  check (end_date is null or end_date >= start_date),
  check (
    (type = 'transfer' and destination_account_id is not null and destination_account_id <> account_id and category_id is null)
    or (type <> 'transfer' and destination_account_id is null)
  ),
  foreign key (account_id, user_id) references public.accounts (id, user_id) on delete cascade,
  foreign key (destination_account_id, user_id) references public.accounts (id, user_id) on delete cascade,
  foreign key (category_id, user_id) references public.categories (id, user_id) on delete set null (category_id)
);
create index recurring_due_idx on public.recurring_transactions (user_id, next_run_date) where is_active;
create index recurring_account_idx on public.recurring_transactions (account_id);
create index recurring_dest_idx on public.recurring_transactions (destination_account_id);
create index recurring_category_idx on public.recurring_transactions (category_id);
create trigger recurring_updated_at before update on public.recurring_transactions
  for each row execute function private.tg_set_updated_at();

-- ---------------------------------------------------------------------
-- Transactions
-- ---------------------------------------------------------------------
create table public.transactions (
  id                     uuid primary key default gen_random_uuid(),
  user_id                uuid not null default auth.uid() references auth.users (id) on delete cascade,
  type                   text not null check (type in ('income', 'expense', 'transfer')),
  amount                 numeric(18, 2) not null check (amount > 0 and amount < 10000000000000000),
  category_id            uuid,
  account_id             uuid not null,
  destination_account_id uuid,
  transaction_date       date not null default current_date,
  description            text check (char_length(description) <= 200),
  notes                  text check (char_length(notes) <= 2000),
  attachment_url         text check (char_length(attachment_url) <= 500),
  recurring_id           uuid,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now(),
  unique (id, user_id),
  constraint transactions_shape check (
    (type = 'transfer' and destination_account_id is not null and destination_account_id <> account_id and category_id is null)
    or (type <> 'transfer' and destination_account_id is null)
  ),
  foreign key (account_id, user_id) references public.accounts (id, user_id) on delete no action,
  foreign key (destination_account_id, user_id) references public.accounts (id, user_id) on delete no action,
  foreign key (category_id, user_id) references public.categories (id, user_id) on delete set null (category_id),
  foreign key (recurring_id, user_id) references public.recurring_transactions (id, user_id) on delete set null (recurring_id)
);
create index transactions_user_date_idx on public.transactions (user_id, transaction_date desc, created_at desc);
create index transactions_account_idx on public.transactions (account_id);
create index transactions_dest_idx on public.transactions (destination_account_id);
create index transactions_category_idx on public.transactions (category_id);
create unique index transactions_recurring_once_idx on public.transactions (recurring_id, transaction_date)
  where recurring_id is not null;
create trigger transactions_updated_at before update on public.transactions
  for each row execute function private.tg_set_updated_at();

-- ---------------------------------------------------------------------
-- Savings goals and their append-only ledger
-- ---------------------------------------------------------------------
create table public.savings_goals (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name           text not null check (char_length(btrim(name)) between 1 and 100),
  target_amount  numeric(18, 2) not null check (target_amount > 0),
  current_amount numeric(18, 2) not null default 0 check (current_amount >= 0),
  start_date     date not null default current_date,
  target_date    date,
  description    text check (char_length(description) <= 2000),
  image_path     text check (char_length(image_path) <= 500),
  color          text not null default '#16a34a' check (color ~ '^#[0-9a-fA-F]{6}$'),
  account_id     uuid,
  status         text not null default 'active' check (status in ('active', 'completed', 'archived')),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (id, user_id),
  check (target_date is null or target_date >= start_date),
  foreign key (account_id, user_id) references public.accounts (id, user_id) on delete set null (account_id)
);
create index savings_goals_user_idx on public.savings_goals (user_id);
create index savings_goals_account_idx on public.savings_goals (account_id);
create trigger savings_goals_updated_at before update on public.savings_goals
  for each row execute function private.tg_set_updated_at();

create table public.savings_entries (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null default auth.uid() references auth.users (id) on delete cascade,
  goal_id           uuid not null,
  entry_type        text not null check (entry_type in ('contribution', 'withdrawal', 'reversal')),
  amount            numeric(18, 2) not null check (amount <> 0),
  entry_date        date not null default current_date,
  note              text check (char_length(note) <= 500),
  account_id        uuid,
  transaction_id    uuid,
  reverses_entry_id uuid unique,
  created_at        timestamptz not null default now(),
  unique (id, user_id),
  check ((entry_type = 'contribution' and amount > 0) or (entry_type = 'withdrawal' and amount < 0) or entry_type = 'reversal'),
  check ((entry_type = 'reversal') = (reverses_entry_id is not null)),
  foreign key (goal_id, user_id) references public.savings_goals (id, user_id) on delete cascade,
  foreign key (account_id, user_id) references public.accounts (id, user_id) on delete set null (account_id),
  foreign key (transaction_id, user_id) references public.transactions (id, user_id) on delete set null (transaction_id),
  foreign key (reverses_entry_id, user_id) references public.savings_entries (id, user_id) on delete cascade
);
create index savings_entries_goal_idx on public.savings_entries (goal_id, created_at);
create index savings_entries_tx_idx on public.savings_entries (transaction_id);
create index savings_entries_account_idx on public.savings_entries (account_id);

-- ---------------------------------------------------------------------
-- Budgets (category_id null = overall monthly budget)
-- ---------------------------------------------------------------------
create table public.budgets (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references auth.users (id) on delete cascade,
  month           date not null check (extract(day from month) = 1),
  category_id     uuid,
  amount          numeric(18, 2) not null check (amount > 0),
  alert_threshold smallint not null default 80 check (alert_threshold between 1 and 100),
  notes           text check (char_length(notes) <= 500),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  foreign key (category_id, user_id) references public.categories (id, user_id) on delete cascade
);
create unique index budgets_category_month_uidx on public.budgets (user_id, month, category_id) where category_id is not null;
create unique index budgets_overall_month_uidx on public.budgets (user_id, month) where category_id is null;
create index budgets_category_idx on public.budgets (category_id);
create trigger budgets_updated_at before update on public.budgets
  for each row execute function private.tg_set_updated_at();

create or replace function private.tg_budgets_validate()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.category_id is not null and not exists (
    select 1 from public.categories c where c.id = new.category_id and c.type = 'expense'
  ) then
    raise exception 'Төсвийг зөвхөн зарлагын ангилалд тогтооно.' using errcode = '22023';
  end if;
  return new;
end $$;
create trigger budgets_validate before insert or update on public.budgets
  for each row execute function private.tg_budgets_validate();

-- ---------------------------------------------------------------------
-- Personal goals + subtasks
-- ---------------------------------------------------------------------
create table public.goals (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title        text not null check (char_length(btrim(title)) between 1 and 200),
  description  text check (char_length(description) <= 5000),
  period       text not null default 'monthly' check (period in ('daily', 'weekly', 'monthly', 'yearly', 'long_term')),
  start_date   date not null default current_date,
  deadline     date,
  priority     text not null default 'medium' check (priority in ('low', 'medium', 'high')),
  status       text not null default 'not_started' check (status in ('not_started', 'in_progress', 'completed', 'cancelled')),
  progress     smallint not null default 0 check (progress between 0 and 100),
  completed_at timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (id, user_id),
  check (deadline is null or deadline >= start_date)
);
create index goals_user_status_idx on public.goals (user_id, status);
create trigger goals_updated_at before update on public.goals
  for each row execute function private.tg_set_updated_at();

create or replace function private.tg_goals_status()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.status = 'completed' then
    new.progress := 100;
    new.completed_at := coalesce(new.completed_at, now());
  else
    new.completed_at := null;
  end if;
  return new;
end $$;
create trigger goals_status before insert or update on public.goals
  for each row execute function private.tg_goals_status();

create table public.goal_subtasks (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  goal_id    uuid not null,
  title      text not null check (char_length(btrim(title)) between 1 and 200),
  is_done    boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (goal_id, user_id) references public.goals (id, user_id) on delete cascade
);
create index goal_subtasks_goal_idx on public.goal_subtasks (goal_id, sort_order);
create trigger goal_subtasks_updated_at before update on public.goal_subtasks
  for each row execute function private.tg_set_updated_at();

-- Recompute goal progress from its subtasks whenever they change.
create or replace function private.tg_goal_subtasks_progress()
returns trigger language plpgsql set search_path = '' as $$
declare
  v_goal uuid := coalesce(new.goal_id, old.goal_id);
  v_total int;
  v_done int;
  v_progress int;
begin
  select count(*), count(*) filter (where is_done) into v_total, v_done
  from public.goal_subtasks where goal_id = v_goal;
  if v_total = 0 then
    return null;
  end if;
  v_progress := floor(v_done * 100.0 / v_total);
  update public.goals g set
    progress = v_progress,
    status = case
      when g.status = 'cancelled' then g.status
      when v_progress = 100 then 'completed'
      when v_progress > 0 then 'in_progress'
      when g.status = 'completed' then 'in_progress'
      else g.status
    end
  where g.id = v_goal;
  return null;
end $$;
create trigger goal_subtasks_progress after insert or update or delete on public.goal_subtasks
  for each row execute function private.tg_goal_subtasks_progress();

-- ---------------------------------------------------------------------
-- Tasks & reminders
-- ---------------------------------------------------------------------
create table public.tasks (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title        text not null check (char_length(btrim(title)) between 1 and 200),
  description  text check (char_length(description) <= 5000),
  period       text not null default 'daily' check (period in ('daily', 'weekly', 'monthly')),
  due_date     date,
  due_time     time,
  priority     text not null default 'medium' check (priority in ('low', 'medium', 'high')),
  status       text not null default 'todo' check (status in ('todo', 'in_progress', 'done')),
  goal_id      uuid,
  completed_at timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (id, user_id),
  foreign key (goal_id, user_id) references public.goals (id, user_id) on delete set null (goal_id)
);
create index tasks_user_due_idx on public.tasks (user_id, due_date);
create index tasks_user_status_idx on public.tasks (user_id, status);
create index tasks_goal_idx on public.tasks (goal_id);
create trigger tasks_updated_at before update on public.tasks
  for each row execute function private.tg_set_updated_at();

create or replace function private.tg_tasks_completed()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.status = 'done' then
    new.completed_at := coalesce(new.completed_at, now());
  else
    new.completed_at := null;
  end if;
  return new;
end $$;
create trigger tasks_completed before insert or update on public.tasks
  for each row execute function private.tg_tasks_completed();

create table public.reminders (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title        text not null check (char_length(btrim(title)) between 1 and 200),
  note         text check (char_length(note) <= 1000),
  remind_at    timestamptz not null,
  task_id      uuid,
  is_dismissed boolean not null default false,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  foreign key (task_id, user_id) references public.tasks (id, user_id) on delete cascade
);
create index reminders_user_time_idx on public.reminders (user_id, remind_at) where not is_dismissed;
create index reminders_task_idx on public.reminders (task_id);
create trigger reminders_updated_at before update on public.reminders
  for each row execute function private.tg_set_updated_at();

-- ---------------------------------------------------------------------
-- Habits
-- ---------------------------------------------------------------------
create table public.habits (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name            text not null check (char_length(btrim(name)) between 1 and 100),
  description     text check (char_length(description) <= 1000),
  color           text not null default '#2563eb' check (color ~ '^#[0-9a-fA-F]{6}$'),
  target_per_week smallint not null default 7 check (target_per_week between 1 and 7),
  is_archived     boolean not null default false,
  sort_order      integer not null default 0,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (id, user_id)
);
create index habits_user_idx on public.habits (user_id);
create trigger habits_updated_at before update on public.habits
  for each row execute function private.tg_set_updated_at();

create table public.habit_logs (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  habit_id   uuid not null,
  log_date   date not null,
  created_at timestamptz not null default now(),
  unique (habit_id, log_date),
  foreign key (habit_id, user_id) references public.habits (id, user_id) on delete cascade
);
create index habit_logs_user_date_idx on public.habit_logs (user_id, log_date);

-- ---------------------------------------------------------------------
-- Notes (Markdown)
-- ---------------------------------------------------------------------
create table public.notes (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title      text not null check (char_length(btrim(title)) between 1 and 200),
  content    text not null default '' check (char_length(content) <= 100000),
  category   text check (char_length(category) <= 50),
  is_pinned  boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index notes_user_idx on public.notes (user_id, is_pinned desc, updated_at desc);
create trigger notes_updated_at before update on public.notes
  for each row execute function private.tg_set_updated_at();

-- =====================================================================
-- Financial integrity triggers
-- =====================================================================

-- Validation that needs lookups (category type, transfer currencies, savings lock).
create or replace function private.tg_transactions_validate()
returns trigger language plpgsql set search_path = '' as $$
declare
  v_cat_type text;
  v_cur_from text;
  v_cur_to text;
begin
  -- pg_trigger_depth() > 1 means a cascaded delete (e.g. the owner's auth user was removed).
  if tg_op in ('UPDATE', 'DELETE') and pg_trigger_depth() <= 1 and exists (
    select 1 from public.savings_entries se where se.transaction_id = old.id
  ) then
    raise exception 'Энэ гүйлгээ хуримтлалын бүртгэлтэй холбоотой. Хуримтлалын хуудаснаас буцаалт хийнэ үү.'
      using errcode = '23514';
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;

  if new.category_id is not null then
    select c.type into v_cat_type from public.categories c where c.id = new.category_id;
    if v_cat_type is distinct from new.type then
      raise exception 'Ангиллын төрөл гүйлгээний төрөлтэй таарахгүй байна.' using errcode = '22023';
    end if;
  end if;

  if new.type = 'transfer' then
    select a.currency into v_cur_from from public.accounts a where a.id = new.account_id;
    select a.currency into v_cur_to from public.accounts a where a.id = new.destination_account_id;
    if v_cur_from is distinct from v_cur_to then
      raise exception 'Өөр валюттай данс хооронд шилжүүлэг хийх боломжгүй.' using errcode = '22023';
    end if;
  end if;

  return new;
end $$;
create trigger transactions_validate before insert or update or delete on public.transactions
  for each row execute function private.tg_transactions_validate();

-- Balance maintenance. SECURITY DEFINER because clients cannot write
-- accounts.current_balance; composite FKs guarantee both accounts belong
-- to the same user as the transaction row (which RLS already checked).
create or replace function private.tg_transactions_balance()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op in ('UPDATE', 'DELETE') then
    if old.type = 'income' then
      update public.accounts set current_balance = current_balance - old.amount where id = old.account_id;
    elsif old.type = 'expense' then
      update public.accounts set current_balance = current_balance + old.amount where id = old.account_id;
    else
      update public.accounts set current_balance = current_balance + old.amount where id = old.account_id;
      update public.accounts set current_balance = current_balance - old.amount where id = old.destination_account_id;
    end if;
  end if;

  if tg_op in ('INSERT', 'UPDATE') then
    if new.type = 'income' then
      update public.accounts set current_balance = current_balance + new.amount where id = new.account_id;
    elsif new.type = 'expense' then
      update public.accounts set current_balance = current_balance - new.amount where id = new.account_id;
    else
      update public.accounts set current_balance = current_balance - new.amount where id = new.account_id;
      update public.accounts set current_balance = current_balance + new.amount where id = new.destination_account_id;
    end if;
  end if;

  return null;
end $$;
create trigger transactions_balance after insert or update or delete on public.transactions
  for each row execute function private.tg_transactions_balance();

-- Category type can't change while it is in use.
create or replace function private.tg_categories_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.type <> old.type and (
    exists (select 1 from public.transactions t where t.category_id = old.id)
    or exists (select 1 from public.recurring_transactions r where r.category_id = old.id)
    or exists (select 1 from public.budgets b where b.category_id = old.id)
  ) then
    raise exception 'Ашиглагдаж буй ангиллын төрлийг өөрчлөх боломжгүй.' using errcode = '22023';
  end if;
  return new;
end $$;
create trigger categories_guard before update on public.categories
  for each row execute function private.tg_categories_guard();

-- Savings: goals start at zero and are driven by the ledger.
create or replace function private.tg_savings_goals_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.current_amount := 0;
    if new.status = 'completed' then new.status := 'active'; end if;
  elsif new.status <> 'archived' then
    new.status := case when new.current_amount >= new.target_amount then 'completed' else 'active' end;
  end if;
  return new;
end $$;
create trigger savings_goals_guard before insert or update on public.savings_goals
  for each row execute function private.tg_savings_goals_guard();

create or replace function private.tg_savings_entries_apply()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.savings_goals
     set current_amount = current_amount + new.amount
   where id = new.goal_id;
  return null;
end $$;
create trigger savings_entries_apply after insert on public.savings_entries
  for each row execute function private.tg_savings_entries_apply();

-- Entries are an immutable audit log.
create or replace function private.tg_savings_entries_immutable()
returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception 'Хуримтлалын түүхийг засах боломжгүй. Буцаалт хийнэ үү.' using errcode = '42501';
end $$;
create trigger savings_entries_immutable before update on public.savings_entries
  for each row execute function private.tg_savings_entries_immutable();

-- =====================================================================
-- First-user setup: the first auth user becomes the owner; any further
-- sign-up is rejected at the database level.
-- =====================================================================
create or replace function private.seed_default_categories(p_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into public.categories (user_id, name, type, color, icon, is_default, sort_order) values
    (p_user, 'Цалин',          'income',  '#16a34a', 'briefcase',   true, 1),
    (p_user, 'Бизнес',         'income',  '#0d9488', 'store',       true, 2),
    (p_user, 'Нэмэлт орлого',  'income',  '#65a30d', 'plus-circle', true, 3),
    (p_user, 'Хүүгийн орлого', 'income',  '#0891b2', 'percent',     true, 4),
    (p_user, 'Бусад',          'income',  '#64748b', 'circle',      true, 5),
    (p_user, 'Хоол хүнс',      'expense', '#ea580c', 'utensils',    true, 1),
    (p_user, 'Тээвэр',         'expense', '#2563eb', 'car',         true, 2),
    (p_user, 'Орон сууц',      'expense', '#7c3aed', 'home',        true, 3),
    (p_user, 'Тог цахилгаан',  'expense', '#eab308', 'zap',         true, 4),
    (p_user, 'Интернэт',       'expense', '#0ea5e9', 'wifi',        true, 5),
    (p_user, 'Хувцас',         'expense', '#db2777', 'shirt',       true, 6),
    (p_user, 'Эрүүл мэнд',     'expense', '#dc2626', 'heart-pulse', true, 7),
    (p_user, 'Амралт',         'expense', '#14b8a6', 'palmtree',    true, 8),
    (p_user, 'Бусад',          'expense', '#64748b', 'circle',      true, 9)
  on conflict (user_id, type, name) do nothing;
end $$;

create or replace function private.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.app_owner) then
    raise exception 'MY LIFE нь нэг эзэмшигчтэй хувийн апп тул шинэ хэрэглэгч бүртгэх боломжгүй.'
      using errcode = '42501';
  end if;
  insert into public.app_owner (user_id) values (new.id);
  insert into public.profiles (user_id, full_name)
    values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', ''));
  perform private.seed_default_categories(new.id);
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();
