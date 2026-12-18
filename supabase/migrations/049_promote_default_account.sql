-- Hiding or deleting the main account left the user with no main account. Promote the oldest remaining bank
-- account (else the oldest of any kind) so new entries still have a default.
create or replace function public.remove_financial_account(p_id uuid)
returns text language plpgsql security invoker set search_path='' as $$
declare uid uuid := public.current_user_id(); outcome text;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  perform 1 from public.financial_accounts where id=p_id and user_id=uid for update;
  if not found then raise exception 'account_not_found'; end if;
  if exists(select 1 from public.account_transfers where p_id in (from_account_id,to_account_id))
     or exists(select 1 from public.transaction_annotations where account_id=p_id)
     or exists(select 1 from public.recurring_bills where p_id in (account_id,card_account_id))
     or exists(select 1 from public.installment_plans where account_id=p_id) then
    update public.financial_accounts set archived_at=coalesce(archived_at,now()), is_default=false where id=p_id and user_id=uid;
    outcome := 'archived';
  else
    delete from public.financial_accounts where id=p_id and user_id=uid;
    outcome := 'deleted';
  end if;
  if not exists(select 1 from public.financial_accounts where user_id=uid and is_default and archived_at is null) then
    update public.financial_accounts set is_default=true where id=(
      select id from public.financial_accounts where user_id=uid and archived_at is null
      order by (kind='bank') desc, created_at, id limit 1);
  end if;
  return outcome;
end;
$$;
revoke all on function public.remove_financial_account(uuid) from public,anon;
grant execute on function public.remove_financial_account(uuid) to authenticated;
