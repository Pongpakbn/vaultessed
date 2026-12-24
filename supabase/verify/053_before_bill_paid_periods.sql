-- Read-only. Run BEFORE migration 053: the periods that will show as unpaid once 053 has run.
-- Same rule as 053: history up to the legacy floor, or before the first recorded payment, stays settled.
-- No rows means no old period comes back. What to do with a listed period: see 053 in DEPLOY.md.
with bills as (
  select b.id, b.name, b.frequency, b.amount, b.is_active, b.created_at, b.last_paid_due_date, b.payment_legacy_floor,
    case b.frequency when 'weekly' then 'week' when 'yearly' then 'year' else 'month' end as unit
  from public.recurring_bills b
  where b.last_paid_due_date is not null
), paid as (
  select p.bill_id, date_trunc(b.unit, p.due_date::timestamp) as period_start
  from public.bill_payments p join bills b on b.id = p.bill_id
), settled as (
  select b.*, greatest(
    date_trunc(b.unit, b.payment_legacy_floor::timestamp) + ('1 ' || b.unit)::interval - interval '1 day',
    (select min(p.period_start) - interval '1 day' from paid p where p.bill_id = b.id)) as settled_through
  from bills b
)
select distinct s.id as bill_id, s.name, s.frequency, s.amount, s.is_active, date_trunc(s.unit, day)::date as unpaid_from
from settled s
cross join lateral generate_series(
  greatest(s.settled_through + interval '1 day', (s.created_at at time zone 'Asia/Bangkok')::date::timestamp),
  s.last_paid_due_date::timestamp, interval '1 day') day
where not exists (select 1 from paid p where p.bill_id = s.id and p.period_start = date_trunc(s.unit, day))
order by bill_id, unpaid_from;
