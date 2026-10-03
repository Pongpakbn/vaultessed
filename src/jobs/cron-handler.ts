// Shared request handler behind BOTH cron route files:
//   POST|GET /api/notifications/cron/morning  (vercel.json: 5 2 * * *)
//   POST|GET /api/notifications/cron/evening  (vercel.json: 5 13 * * *)
// The two paths exist only because Vercel Cron requires a unique
// path per schedule entry — which set of jobs actually runs is
// decided inside runScheduledNotifications from the Bangkok clock,
// so hitting either path manually behaves identically.
//
// Auth: the request MUST carry the CRON_SECRET as an Authorization
// "Bearer <secret>" header — exactly what Vercel Cron sends, and what
// manual runs should send too (curl -H "Authorization: Bearer …").
// A ?secret= query parameter is deliberately NOT accepted: query
// strings end up in platform/access logs. The comparison is
// constant-time. Without a configured CRON_SECRET the endpoint
// refuses to run (401) rather than run unauthenticated.
//
// ?force=1 (still authenticated) bypasses the time windows and the
// jobs' own calendar gates — manual testing only.
//
// Idempotency lives inside the jobs (notification_logs) — calling
// this twice in a period sends nothing twice.

import { timingSafeEqual } from "node:crypto";

import { pushMessage } from "@/lib/line/client";
import { captureException } from "@/lib/monitoring";
import { getSupabaseServiceRoleClient } from "@/lib/supabase/service-role";

import { runScheduledNotifications } from "./run-scheduled";

function isAuthorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return false; // unconfigured = refuse to run

  const header = request.headers.get("authorization") ?? "";
  if (!header.startsWith("Bearer ")) return false;
  const presented = Buffer.from(header.slice("Bearer ".length), "utf8");
  const expected = Buffer.from(secret, "utf8");
  return (
    presented.length === expected.length && timingSafeEqual(presented, expected)
  );
}

export async function handleNotificationsCronRequest(
  request: Request
): Promise<Response> {
  if (!isAuthorized(request)) {
    return new Response(null, { status: 401 });
  }

  let supabase: ReturnType<typeof getSupabaseServiceRoleClient> | null = null;
  try {
    supabase = getSupabaseServiceRoleClient();
  } catch {
    supabase = null;
  }
  if (!supabase) {
    return Response.json({ error: "supabase_not_configured" }, { status: 503 });
  }

  const url = new URL(request.url);
  const force = ["1", "true", "yes"].includes(
    (url.searchParams.get("force") ?? "").toLowerCase()
  );

  try {
    const result = await runScheduledNotifications(
      {
        supabase,
        push: (toUserId, messages) => pushMessage(toUserId, messages),
        now: () => new Date(),
        appUrl: process.env.NEXT_PUBLIC_APP_URL?.trim() ?? "",
      },
      { force }
    );
    return Response.json({ ok: true, ...result });
  } catch (error) {
    console.error(
      JSON.stringify({
        scope: "notifications_cron",
        event: "cron_failed",
        timestamp: new Date().toISOString(),
        error: error instanceof Error ? error.message : String(error),
      })
    );
    await captureException(error, { path: "notifications_cron" });
    return Response.json({ error: "cron_failed" }, { status: 500 });
  }
}
