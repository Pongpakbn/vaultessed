-- Set the account of many entries at once, and fill an account in only where none is set. Apply after 043.
-- Safe to re-run. The web app keeps working before this runs: the bulk action says this migration is needed
-- and statement import falls back to tagging row by row.
begin;

-- 1. Bulk set (or clear, with null) the account ---------------------------------------------------------
-- Only account_id changes: the analysis category and balance checkpoint on the annotation are kept. Linked
-- transfer legs and cancelled expenses abort the whole batch, like bulk_categorize.
create or replace function public.bulk_set_account(p_direction text, p_ids uuid[], p_account_id uuid)
returns integer language plpgsql security definer set search_path='' as $$
declare uid uuid := public.current_user_id(); record_id uuid; row_data jsonb; n integer:=0;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if p_direction is null or p_direction not in ('expense','income') or p_ids is null or cardinality(p_ids) not between 1 and 500 then
    raise exception 'invalid_batch';
  end if;
  if p_account_id is not null and not exists(
    select 1 from public.financial_accounts where id=p_account_id and user_id=uid and archived_at is null) then
    raise exception 'account_not_found';
  end if;
  for record_id in select distinct unnest(p_ids) order by 1 loop
    row_data:=public.owned_transaction(p_direction,record_id);
    if exists(select 1 from public.transaction_annotations where user_id=uid and kind<>'normal' and
        ((p_direction='expense' and expense_id=record_id) or (p_direction='income' and income_id=record_id)))
      or (p_direction='expense' and row_data->>'status'='cancelled') then
      raise exception 'batch_linked_or_cancelled';
    end if;
    if p_account_id is null then
      update public.transaction_annotations set account_id=null where user_id=uid and
        ((p_direction='expense' and expense_id=record_id) or (p_direction='income' and income_id=record_id));
    elsif p_direction='expense' then
      insert into public.transaction_annotations(user_id,expense_id,account_id) values(uid,record_id,p_account_id)
      on conflict(expense_id) do update set account_id=excluded.account_id;
    else
      insert into public.transaction_annotations(user_id,income_id,account_id) values(uid,record_id,p_account_id)
      on conflict(income_id) do update set account_id=excluded.account_id;
    end if;
    n:=n+1;
  end loop;
  return n;
end;
$$;
revoke all on function public.bulk_set_account(text,uuid[],uuid) from public,anon;
grant execute on function public.bulk_set_account(text,uuid[],uuid) to authenticated;

-- 2. Fill in an account only where none is set -----------------------------------------------------------
-- Used by statement import: it tags new rows, and repairs rows an earlier import saved but could not tag,
-- without ever overriding an account the user chose. Keeps the category a saved rule already applied.
create or replace function public.assign_account_if_missing(p_direction text, p_id uuid, p_account_id uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare uid uuid := public.current_user_id(); changed integer;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if p_direction not in ('expense','income') then raise exception 'invalid_direction'; end if;
  if not exists(select 1 from public.financial_accounts where id=p_account_id and user_id=uid and archived_at is null) then
    raise exception 'account_not_found';
  end if;
  perform public.owned_transaction(p_direction,p_id);
  if p_direction='expense' then
    insert into public.transaction_annotations(user_id,expense_id,account_id) values(uid,p_id,p_account_id)
    on conflict(expense_id) do update set account_id=excluded.account_id
      where public.transaction_annotations.account_id is null;
  else
    insert into public.transaction_annotations(user_id,income_id,account_id) values(uid,p_id,p_account_id)
    on conflict(income_id) do update set account_id=excluded.account_id
      where public.transaction_annotations.account_id is null;
  end if;
  get diagnostics changed = row_count;
  return changed > 0;
end;
$$;
revoke all on function public.assign_account_if_missing(text,uuid,uuid) from public,anon;
grant execute on function public.assign_account_if_missing(text,uuid,uuid) to authenticated;

notify pgrst,'reload schema';
commit;
