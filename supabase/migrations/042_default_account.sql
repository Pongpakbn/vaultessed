-- Default account. Apply after 041. Safe to re-run. The web app keeps working before this runs:
-- the accounts page just cannot mark a default yet.
begin;

-- 1. Column and invariants ------------------------------------------------------------------------
-- At most one default per user, and an archived account is never the default.
alter table public.financial_accounts add column if not exists is_default boolean not null default false;
create unique index if not exists financial_accounts_one_default_idx
  on public.financial_accounts(user_id) where is_default;
alter table public.financial_accounts drop constraint if exists financial_accounts_default_visible_check;
alter table public.financial_accounts add constraint financial_accounts_default_visible_check
  check (not (is_default and archived_at is not null));

-- 2. The first account a user creates becomes the default ----------------------------------------
create or replace function public.financial_accounts_first_default()
returns trigger language plpgsql set search_path='' as $$
begin
  if new.archived_at is null and not new.is_default
     and not exists(select 1 from public.financial_accounts where user_id=new.user_id and is_default) then
    new.is_default:=true;
  end if;
  return new;
end;
$$;
revoke all on function public.financial_accounts_first_default() from public;
drop trigger if exists financial_accounts_first_default on public.financial_accounts;
create trigger financial_accounts_first_default before insert on public.financial_accounts
  for each row execute function public.financial_accounts_first_default();

-- 3. Choosing and clearing --------------------------------------------------------------------------
-- Run as the caller, so the owner-only RLS policy applies. Clearing first keeps the partial unique
-- index satisfied at every statement.
create or replace function public.set_default_account(p_id uuid)
returns void language plpgsql security invoker set search_path='' as $$
declare uid uuid := public.current_user_id();
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  perform 1 from public.financial_accounts where id=p_id and user_id=uid and archived_at is null for update;
  if not found then raise exception 'account_not_found'; end if;
  update public.financial_accounts set is_default=false where user_id=uid and is_default and id<>p_id;
  update public.financial_accounts set is_default=true where id=p_id and user_id=uid;
end;
$$;
revoke all on function public.set_default_account(uuid) from public,anon;
grant execute on function public.set_default_account(uuid) to authenticated;

create or replace function public.clear_default_account()
returns void language plpgsql security invoker set search_path='' as $$
declare uid uuid := public.current_user_id();
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  update public.financial_accounts set is_default=false where user_id=uid and is_default;
end;
$$;
revoke all on function public.clear_default_account() from public,anon;
grant execute on function public.clear_default_account() to authenticated;

-- 4. Archiving an account also clears its default flag (no account is picked in its place) --------
create or replace function public.remove_financial_account(p_id uuid)
returns text language plpgsql security invoker set search_path='' as $$
declare uid uuid := public.current_user_id();
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  perform 1 from public.financial_accounts where id=p_id and user_id=uid for update;
  if not found then raise exception 'account_not_found'; end if;
  if exists(select 1 from public.account_transfers where p_id in (from_account_id,to_account_id))
     or exists(select 1 from public.transaction_annotations where account_id=p_id) then
    update public.financial_accounts set archived_at=coalesce(archived_at,now()), is_default=false where id=p_id and user_id=uid;
    return 'archived';
  end if;
  delete from public.financial_accounts where id=p_id and user_id=uid;
  return 'deleted';
end;
$$;
revoke all on function public.remove_financial_account(uuid) from public,anon;
grant execute on function public.remove_financial_account(uuid) to authenticated;

notify pgrst,'reload schema';
commit;
