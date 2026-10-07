-- 019_receipt_hash.sql
--
-- RUN BEFORE deploying the app version that writes receipt_hash; older
-- builds never touch the column, so applying early is safe.
--
-- Users resend a slip while it is still being read, which created two
-- pending expenses. The LINE webhook now stores a sha256 of the image
-- bytes (never the image) and answers a resent slip with the existing
-- row. The unique index also catches two copies read at the same time.
-- Cancelled rows are left out so a slip cancelled by mistake can be
-- sent again. Idempotent.

alter table public.expenses
  add column if not exists receipt_hash text;

create unique index if not exists expenses_user_receipt_hash_key
  on public.expenses (user_id, receipt_hash)
  where receipt_hash is not null and status <> 'cancelled';
