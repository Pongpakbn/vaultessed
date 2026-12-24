-- Unlinking an adjusted installment puts its planned amount back. Apply after 047. Safe to re-run.
-- 036 writes the amount really paid over the planned one, so an unlinked installment used to keep it and the plan
-- total no longer matched. The planned amount is now kept with the payment link while the link exists.
-- Links made before this migration have no planned amount: they keep the current amount when unlinked.
-- The web app works the same before and after this runs.
begin;

alter table public.installment_payments add column if not exists planned_amount numeric;

create or replace function public.reconcile_installment_payment(
  p_plan_id uuid,p_due_date date,p_expense_id uuid,p_expected_amount numeric,p_actual_amount numeric
) returns uuid language plpgsql security definer set search_path='' as $$
declare uid uuid := public.current_user_id(); plan public.installment_plans; expense public.expenses; expected numeric; term_index integer; payment_id uuid;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  select * into plan from public.installment_plans where id=p_plan_id and user_id=uid for update;
  if not found or not plan.is_active then raise exception 'installment_not_found'; end if;
  select (value->>'amount')::numeric,(ordinality-1)::integer into expected,term_index
    from jsonb_array_elements(plan.terms) with ordinality where (value->>'dueDate')::date=p_due_date;
  if expected is null then raise exception 'invalid_installment'; end if;
  if p_expected_amount is null or p_expected_amount<>expected then raise exception 'installment_changed'; end if;
  select * into expense from public.expenses where id=p_expense_id and user_id=uid for update;
  if not found then raise exception 'expense_not_available'; end if;
  if p_actual_amount is null or p_actual_amount<>expense.amount then raise exception 'installment_changed'; end if;
  if expense.amount is null or expense.amount<=0 or expense.amount>10000000 or round(expense.amount,2)<>expense.amount then raise exception 'expense_not_available'; end if;
  update public.installment_plans
    set terms=jsonb_set(plan.terms,array[term_index::text,'amount'],to_jsonb(expense.amount)),updated_at=now()
    where id=p_plan_id;
  -- Reuse all existing checks: status, future dates, transfers, ordinary bills,
  -- duplicate links, ownership and full amount. Any exception rolls back the update.
  payment_id:=public.link_installment_payment(p_plan_id,p_due_date,p_expense_id);
  update public.installment_payments set planned_amount=expected where id=payment_id;
  return payment_id;
end;
$$;
revoke all on function public.reconcile_installment_payment(uuid,date,uuid,numeric,numeric) from public,anon;
grant execute on function public.reconcile_installment_payment(uuid,date,uuid,numeric,numeric) to authenticated;

-- A trigger, not a change to unlink_installment_payment: deleting the expense or unconfirming it also removes the link.
-- Only this installment is touched, so edits made to the rest of the plan stay. When the plan itself is being deleted
-- there is no plan row left to update.
create or replace function public.restore_planned_installment_amount()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  update public.installment_plans
    set terms=(
        select jsonb_agg(case when (value->>'dueDate')::date=old.due_date
          then jsonb_set(value,'{amount}',to_jsonb(old.planned_amount)) else value end order by ordinality)
        from jsonb_array_elements(terms) with ordinality
      ),updated_at=now()
    where id=old.plan_id;
  return null;
end;
$$;
revoke all on function public.restore_planned_installment_amount() from public,anon,authenticated;
drop trigger if exists installment_payments_restore_planned_amount on public.installment_payments;
create trigger installment_payments_restore_planned_amount after delete on public.installment_payments
for each row when(old.planned_amount is not null) execute function public.restore_planned_installment_amount();

notify pgrst,'reload schema';
commit;
