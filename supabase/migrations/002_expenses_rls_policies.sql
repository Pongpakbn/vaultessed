-- ============================================================
-- 002_expenses_rls_policies — owner-only access to public.expenses
--
-- How to run: Supabase Dashboard → SQL Editor → paste → Run.
-- Run AFTER 001_create_expenses.sql. Idempotent — safe to re-run.
--
-- Access model:
--   • Every policy checks auth.uid() = user_id — a row is only
--     visible/writable to the signed-in user who owns it.
--   • Policies are scoped `to authenticated` — the anon key gets
--     nothing. No public read/write policy exists, by design.
--   • Real CRUD therefore requires an authenticated user. Until a
--     login system exists, the app must stay in mock mode for
--     expenses — no fake permanent user id is used to work around
--     this.
-- ============================================================

-- Safety net in case this runs against a database where RLS is off.
alter table public.expenses enable row level security;

-- ---------- SELECT own ----------
drop policy if exists expenses_select_own on public.expenses;
create policy expenses_select_own on public.expenses
  for select to authenticated
  using (auth.uid() = user_id);

-- ---------- INSERT own ----------
-- with check (not using): the row being inserted must belong to the
-- signed-in user — you cannot create expenses for someone else.
drop policy if exists expenses_insert_own on public.expenses;
create policy expenses_insert_own on public.expenses
  for insert to authenticated
  with check (auth.uid() = user_id);

-- ---------- UPDATE own ----------
-- using:  only own rows are updatable.
-- with check: the row must STILL belong to the same user after the
-- update — ownership cannot be reassigned away.
drop policy if exists expenses_update_own on public.expenses;
create policy expenses_update_own on public.expenses
  for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- ---------- DELETE own ----------
drop policy if exists expenses_delete_own on public.expenses;
create policy expenses_delete_own on public.expenses
  for delete to authenticated
  using (auth.uid() = user_id);
