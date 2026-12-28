-- =====================================================================
-- MY LIFE — 3. Row Level Security & privileges
--
-- * RLS is enabled on EVERY table in the public schema.
-- * Every policy compares user_id with auth.uid() (wrapped in a sub-select
--   so Postgres evaluates it once per statement).
-- * The anon role gets nothing. The authenticated role gets only what the
--   app needs; protected columns (balances, savings totals) and the savings
--   audit log are not writable by clients at all.
-- =====================================================================

-- ---------------------------------------------------------------------
-- RLS: standard four policies on every user-owned table
-- ---------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array[
    'accounts', 'categories', 'recurring_transactions', 'transactions',
    'savings_goals', 'budgets', 'goals', 'goal_subtasks', 'tasks',
    'reminders', 'habits', 'habit_logs', 'notes'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy %I on public.%I for select to authenticated using ((select auth.uid()) = user_id)',
      t || '_select_own', t);
    execute format(
      'create policy %I on public.%I for insert to authenticated with check ((select auth.uid()) = user_id)',
      t || '_insert_own', t);
    execute format(
      'create policy %I on public.%I for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)',
      t || '_update_own', t);
    execute format(
      'create policy %I on public.%I for delete to authenticated using ((select auth.uid()) = user_id)',
      t || '_delete_own', t);
  end loop;
end $$;

-- Savings ledger: read-only for clients (writes go through RPCs).
alter table public.savings_entries enable row level security;
create policy savings_entries_select_own on public.savings_entries
  for select to authenticated using ((select auth.uid()) = user_id);

-- Profile: read and update own row only (created by the sign-up trigger).
alter table public.profiles enable row level security;
create policy profiles_select_own on public.profiles
  for select to authenticated using ((select auth.uid()) = user_id);
create policy profiles_update_own on public.profiles
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Owner marker: readable by the owner only.
alter table public.app_owner enable row level security;
create policy app_owner_select_own on public.app_owner
  for select to authenticated using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------
-- Table privileges
-- ---------------------------------------------------------------------
revoke all on all tables in schema public from anon;
revoke all on all tables in schema public from public;
grant select, insert, update, delete on all tables in schema public to authenticated;

-- accounts.current_balance is trigger-maintained only.
revoke insert, update on public.accounts from authenticated;
grant insert (name, type, currency, initial_balance, description, color, is_archived, sort_order)
  on public.accounts to authenticated;
grant update (name, type, currency, initial_balance, description, color, is_archived, sort_order)
  on public.accounts to authenticated;

-- savings_goals.current_amount is ledger-maintained only.
revoke insert, update on public.savings_goals from authenticated;
grant insert (name, target_amount, start_date, target_date, description, image_path, color, account_id, status)
  on public.savings_goals to authenticated;
grant update (name, target_amount, start_date, target_date, description, image_path, color, account_id, status)
  on public.savings_goals to authenticated;

-- Immutable audit log.
revoke insert, update, delete on public.savings_entries from authenticated;

-- Profile: only these columns are editable; rows are never created/deleted by clients.
revoke insert, update, delete on public.profiles from authenticated;
grant update (full_name, default_currency) on public.profiles to authenticated;

revoke insert, update, delete on public.app_owner from authenticated;

-- ---------------------------------------------------------------------
-- Function privileges
-- ---------------------------------------------------------------------
revoke all on schema private from public;
grant usage on schema private to authenticated;
revoke execute on all functions in schema private from public;
revoke execute on all functions in schema private from anon;
revoke execute on all functions in schema private from authenticated;
-- helpers that invoker-mode RPCs call by name:
grant execute on function private.require_uid() to authenticated;
grant execute on function private.next_occurrence(date, text, int, int) to authenticated;

revoke execute on all functions in schema public from public;
revoke execute on all functions in schema public from anon;
grant execute on function public.add_savings_entry(uuid, numeric, date, uuid, text) to authenticated;
grant execute on function public.reverse_savings_entry(uuid, text) to authenticated;
grant execute on function public.process_recurring_transactions(date) to authenticated;
grant execute on function public.recalculate_balances() to authenticated;
grant execute on function public.report_summary(date, date, text, text) to authenticated;
grant execute on function public.report_category_breakdown(date, date, text, text) to authenticated;
grant execute on function public.budget_progress(date, text) to authenticated;
grant execute on function public.copy_budgets(date, date) to authenticated;
grant execute on function public.import_backup(jsonb) to authenticated;
