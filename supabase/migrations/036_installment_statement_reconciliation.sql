-- Explicitly reconcile one scheduled term with an existing full payment.
-- The Statement expense is never changed; updating the plan and linking is atomic.
begin;
create or replace function public.reconcile_installment_payment(
  p_plan_id uuid,p_due_date date,p_expense_id uuid,p_expected_amount numeric,p_actual_amount numeric
) returns uuid language plpgsql security definer set search_path='' as $$
declare plan public.installment_plans; expense public.expenses; expected numeric; term_index integer;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  select * into plan from public.installment_plans where id=p_plan_id and user_id=auth.uid() for update;
  if not found or not plan.is_active then raise exception 'installment_not_found'; end if;
  select (value->>'amount')::numeric,(ordinality-1)::integer into expected,term_index
    from jsonb_array_elements(plan.terms) with ordinality where (value->>'dueDate')::date=p_due_date;
  if expected is null then raise exception 'invalid_installment'; end if;
  if p_expected_amount is null or p_expected_amount<>expected then raise exception 'installment_changed'; end if;
  select * into expense from public.expenses where id=p_expense_id and user_id=auth.uid() for update;
  if not found then raise exception 'expense_not_available'; end if;
  if p_actual_amount is null or p_actual_amount<>expense.amount then raise exception 'installment_changed'; end if;
  if expense.amount is null or expense.amount<=0 or expense.amount>10000000 or round(expense.amount,2)<>expense.amount then raise exception 'expense_not_available'; end if;
  update public.installment_plans
    set terms=jsonb_set(plan.terms,array[term_index::text,'amount'],to_jsonb(expense.amount)),updated_at=now()
    where id=p_plan_id;
  -- Reuse all existing checks: status, future dates, transfers, ordinary bills,
  -- duplicate links, ownership and full amount. Any exception rolls back the update.
  return public.link_installment_payment(p_plan_id,p_due_date,p_expense_id);
end;
$$;
revoke all on function public.reconcile_installment_payment(uuid,date,uuid,numeric,numeric) from public,anon;
grant execute on function public.reconcile_installment_payment(uuid,date,uuid,numeric,numeric) to authenticated;
commit;
