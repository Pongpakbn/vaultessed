-- Suggested transfers: pairs the user rejected, and linking many pairs in one go. Apply after 045.
-- Safe to re-run. The web app keeps working before this runs: suggestions are still shown, rejecting one is
-- remembered only until the page is reloaded, and confirming says this migration is needed.
begin;

-- 1. Rejected suggestions ----------------------------------------------------------------------------------
-- A suggestion is a pair (one expense, one income) or a single leg. Rejecting one stops it being suggested again.
create table if not exists public.transfer_match_dismissals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  expense_id uuid references public.expenses(id) on delete cascade,
  income_id uuid references public.incomes(id) on delete cascade,
  created_at timestamptz not null default now(),
  check (expense_id is not null or income_id is not null)
);
create index if not exists transfer_match_dismissals_user_idx on public.transfer_match_dismissals(user_id);
alter table public.transfer_match_dismissals enable row level security;
drop policy if exists transfer_dismissals_read_own on public.transfer_match_dismissals;
create policy transfer_dismissals_read_own on public.transfer_match_dismissals for select to authenticated using (user_id = public.current_user_id());
revoke all on public.transfer_match_dismissals from public, anon, authenticated;
grant select on public.transfer_match_dismissals to authenticated, service_role;

create or replace function public.dismiss_transfer_match(p_expense_id uuid, p_income_id uuid)
returns void language plpgsql security definer set search_path='' as $$
declare uid uuid := public.current_user_id();
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if p_expense_id is null and p_income_id is null then raise exception 'invalid_dismissal'; end if;
  if p_expense_id is not null then perform public.owned_transaction('expense',p_expense_id); end if;
  if p_income_id is not null then perform public.owned_transaction('income',p_income_id); end if;
  if not exists(select 1 from public.transfer_match_dismissals where user_id=uid
      and expense_id is not distinct from p_expense_id and income_id is not distinct from p_income_id) then
    insert into public.transfer_match_dismissals(user_id,expense_id,income_id) values(uid,p_expense_id,p_income_id);
  end if;
end;
$$;
revoke all on function public.dismiss_transfer_match(uuid,uuid) from public,anon;
grant execute on function public.dismiss_transfer_match(uuid,uuid) to authenticated;

create or replace function public.clear_transfer_match_dismissals()
returns integer language plpgsql security definer set search_path='' as $$
declare uid uuid := public.current_user_id(); n integer;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  delete from public.transfer_match_dismissals where user_id=uid;
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke all on function public.clear_transfer_match_dismissals() from public,anon;
grant execute on function public.clear_transfer_match_dismissals() to authenticated;

-- 2. Link many transfers in one transaction ---------------------------------------------------------------
-- p_pairs: array of {from, to, amount, date, expense_id?, income_id?}, 1-200 items. Each goes through
-- record_account_transfer, so every existing rule applies. Any failure aborts all of them.
create or replace function public.link_transfer_pairs(p_pairs jsonb)
returns integer language plpgsql security invoker set search_path='' as $$
declare item jsonb; n integer:=0;
begin
  if p_pairs is null or jsonb_typeof(p_pairs)<>'array' or jsonb_array_length(p_pairs) not between 1 and 200 then
    raise exception 'invalid_batch';
  end if;
  for item in select value from jsonb_array_elements(p_pairs) order by value->>'expense_id' nulls last, value->>'income_id' nulls last loop
    perform public.record_account_transfer(
      (item->>'from')::uuid, (item->>'to')::uuid, (item->>'amount')::numeric, (item->>'date')::date,
      nullif(item->>'expense_id','')::uuid, nullif(item->>'income_id','')::uuid);
    n:=n+1;
  end loop;
  return n;
end;
$$;
revoke all on function public.link_transfer_pairs(jsonb) from public,anon;
grant execute on function public.link_transfer_pairs(jsonb) to authenticated;

notify pgrst,'reload schema';
commit;
