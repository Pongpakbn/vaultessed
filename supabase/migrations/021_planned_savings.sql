-- 021_planned_savings.sql
--
-- RUN BEFORE deploying the app version whose finance settings form
-- writes planned_savings; older builds never touch the column, and the
-- snapshot reads a missing value as 0, so applying early is safe.
--
-- Money the user means to set aside before the next income. Safe to
-- Spend subtracts it like the safety buffer (src/lib/finance/
-- safe-to-spend.ts). Idempotent.

alter table public.financial_settings
  add column if not exists planned_savings numeric(12,2) not null default 0
    check (planned_savings >= 0);
