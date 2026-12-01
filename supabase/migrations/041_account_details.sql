-- Account details (kind, institution, last 4 digits) and removing accounts. Apply after 040.
-- Safe to re-run. The web app keeps working before this runs: accounts show their name only and
-- cannot be edited or removed yet.
begin;

-- 1. Details ------------------------------------------------------------------------------------
-- Only the last 4 digits of an account or card number are kept: enough to match a statement to its
-- account, without storing the full number.
alter table public.financial_accounts add column if not exists kind text not null default 'other';
alter table public.financial_accounts add column if not exists institution text;
alter table public.financial_accounts add column if not exists number_last4 text;
alter table public.financial_accounts add column if not exists archived_at timestamptz;

alter table public.financial_accounts drop constraint if exists financial_accounts_kind_check;
alter table public.financial_accounts add constraint financial_accounts_kind_check
  check (kind in ('bank','cash','credit_card','ewallet','other'));
alter table public.financial_accounts drop constraint if exists financial_accounts_institution_check;
alter table public.financial_accounts add constraint financial_accounts_institution_check
  check (institution is null or length(btrim(institution)) between 1 and 40);
alter table public.financial_accounts drop constraint if exists financial_accounts_number_last4_check;
alter table public.financial_accounts add constraint financial_accounts_number_last4_check
  check (number_last4 is null or number_last4 ~ '^[0-9]{4}$');

-- 033 granted select,insert,update with an owner-only policy, so the owner can already edit these.

-- 2. Removing an account -------------------------------------------------------------------------
-- An account nothing points at is deleted. An account with transfers or tagged transactions is
-- archived instead (hidden from lists, history and balances kept), because deleting it would rewrite
-- past transfers. Runs as the caller, so the owner-only RLS policy applies.
create or replace function public.remove_financial_account(p_id uuid)
returns text language plpgsql security invoker set search_path='' as $$
declare uid uuid := public.current_user_id();
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  perform 1 from public.financial_accounts where id=p_id and user_id=uid for update;
  if not found then raise exception 'account_not_found'; end if;
  if exists(select 1 from public.account_transfers where p_id in (from_account_id,to_account_id))
     or exists(select 1 from public.transaction_annotations where account_id=p_id) then
    update public.financial_accounts set archived_at=coalesce(archived_at,now()) where id=p_id and user_id=uid;
    return 'archived';
  end if;
  delete from public.financial_accounts where id=p_id and user_id=uid;
  return 'deleted';
end;
$$;
grant delete on public.financial_accounts to authenticated;
revoke all on function public.remove_financial_account(uuid) from public,anon;
grant execute on function public.remove_financial_account(uuid) to authenticated;

commit;
