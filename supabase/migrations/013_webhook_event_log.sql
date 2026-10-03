-- 013_webhook_event_log.sql
--
-- Shared duplicate-event store for the LINE webhook. LINE redelivers a
-- webhook (same webhookEventId, same body) when its 200 is lost in
-- transit; on serverless each delivery can land on a fresh instance,
-- so an in-process map cannot guard the write path — a redelivered
-- "อาหาร 120" would insert twice. The primary key is the arbiter:
-- the first delivery to INSERT the id owns the event, later ones get
-- 23505 and are skipped (at-most-once processing per event id).
--
-- One row per delivered event (~personal-app volume). Truncate to
-- reclaim space if it ever matters; rows older than LINE's redelivery
-- horizon (minutes) are useless.

create table if not exists public.webhook_event_log (
  webhook_event_id text primary key,
  received_at timestamptz not null default now()
);

alter table public.webhook_event_log enable row level security;

-- No policies on purpose: only the service role (webhook route) may
-- read or write this table.
