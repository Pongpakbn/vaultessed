-- ============================================================
-- 008_add_ai_confidence — OCR confidence for receipt-created expenses
--
-- How to run: Supabase Dashboard → SQL Editor → paste → Run.
-- Run AFTER 001–007. Idempotent — safe to re-run.
--
-- expenses written from Discord receipt OCR (source='discord_receipt')
-- store the extraction confidence (0–1). Rows created any other way
-- keep NULL. No secrets in migrations, ever.
-- ============================================================

alter table public.expenses
  add column if not exists ai_confidence numeric(4, 3)
  check (ai_confidence is null or (ai_confidence >= 0 and ai_confidence <= 1));

comment on column public.expenses.ai_confidence is
  'OCR/vision extraction confidence 0–1; NULL for non-receipt rows';
