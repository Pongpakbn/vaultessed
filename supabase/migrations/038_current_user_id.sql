-- One place that answers "who is the caller". Apply after 037. Safe to re-run.
-- Every policy and function used to call auth.uid() directly. They now call public.current_user_id(),
-- which today just returns auth.uid(). If the app ever moves to another identity source, only this
-- function changes. New migrations must use public.current_user_id(), never auth.uid().
--
-- The rewrite reads the live policies and functions from the catalog instead of repeating them here,
-- so it covers exactly what is deployed. Nothing else about them changes (roles, commands, security
-- definer, search_path and grants stay as they are). A second run finds nothing left to rewrite.
begin;

-- No `set search_path` on purpose: a function with one cannot be inlined into the query plan, which
-- would make every row-level check a function call. The body only names auth.uid() with its schema.
create or replace function public.current_user_id()
returns uuid language sql stable as $$ select auth.uid() $$;
revoke all on function public.current_user_id() from public;
grant execute on function public.current_user_id() to anon, authenticated, service_role;

-- 1. Row-level security policies in public.
do $$
declare p record;
begin
  for p in
    select schemaname, tablename, policyname, qual, with_check from pg_policies
    where schemaname = 'public' and (qual like '%auth.uid()%' or with_check like '%auth.uid()%')
  loop
    execute format('alter policy %I on %I.%I%s%s', p.policyname, p.schemaname, p.tablename,
      case when p.qual like '%auth.uid()%'
        then ' using (' || replace(p.qual, 'auth.uid()', 'public.current_user_id()') || ')' else '' end,
      case when p.with_check like '%auth.uid()%'
        then ' with check (' || replace(p.with_check, 'auth.uid()', 'public.current_user_id()') || ')' else '' end);
  end loop;
end $$;

-- 2. Functions in public (RPCs and triggers). create or replace keeps owner, grants and settings.
do $$
declare f record;
begin
  for f in
    select p.oid from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prokind = 'f' and p.proname <> 'current_user_id'
      and p.prosrc like '%auth.uid()%'
  loop
    execute replace(pg_get_functiondef(f.oid), 'auth.uid()', 'public.current_user_id()');
  end loop;
end $$;

commit;
