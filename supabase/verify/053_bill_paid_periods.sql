-- Read-only verification after applying 053. Every column should be true.
select
  (select count(*) from information_schema.columns where table_schema='public'
    and ((table_name='bill_payments' and column_name in ('covers_from','covers_to') and is_nullable='NO')
      or (table_name='recurring_bills' and column_name='settled_through')))=3 as columns_present,
  not exists(select 1 from public.bill_payments where due_date not between covers_from and covers_to) as payments_cover_their_due_date,
  not exists(select 1 from pg_trigger where tgrelid='public.bill_payments'::regclass and not tgisinternal and tgenabled<>'O') as triggers_enabled,
  not has_function_privilege('authenticated','public.bill_period(text,date)','EXECUTE')
    and not has_function_privilege('anon','public.bill_period(text,date)','EXECUTE') as helper_not_callable_directly,
  has_function_privilege('service_role','public.record_bill_payment_for_user(uuid,uuid,date,text,numeric,date,uuid)','EXECUTE')
    and not has_function_privilege('authenticated','public.record_bill_payment_for_user(uuid,uuid,date,text,numeric,date,uuid)','EXECUTE') as bot_rpc_unchanged;

-- Periods with no payment between a bill's settled history and its latest payment. They show as unpaid from now on.
-- No rows means nothing changes on screen. If a listed period was in fact paid, link its expense to it with "Mark paid" in the app.
select b.id as bill_id, b.frequency, period.covers_from as unpaid_from, period.covers_to as unpaid_to
from public.recurring_bills b
cross join lateral generate_series(
  greatest(b.settled_through+1,(b.created_at at time zone 'Asia/Bangkok')::date)::timestamp,
  b.last_paid_due_date::timestamp, interval '1 day') day
cross join lateral (
  select date_trunc(u.unit,day)::date as covers_from, (date_trunc(u.unit,day)+('1 '||u.unit)::interval-interval '1 day')::date as covers_to
  from (select case b.frequency when 'weekly' then 'week' when 'yearly' then 'year' else 'month' end as unit) u
) period
where not exists(select 1 from public.bill_payments p where p.bill_id=b.id and p.covers_from<=period.covers_to and p.covers_to>=period.covers_from)
group by b.id, b.frequency, period.covers_from, period.covers_to
order by b.id, period.covers_from;
