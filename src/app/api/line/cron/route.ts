// POST|GET /api/line/cron — runs the scheduled LINE notifications
// (bills-due digest + pending-receipt reminder).
//
// Auth: the request MUST carry the CRON_SECRET — as an Authorization
// "Bearer <secret>" header (what Vercel Cron sends) or a ?secret=
// query parameter (manual runs). Without a configured CRON_SECRET
// the endpoint refuses to run (401) rather than run unauthenticated.
//
// Idempotency lives inside the job (line_notification_log dedup keys)
// — calling it twice in a day sends nothing twice.
//
// Scheduling: vercel.json registers a daily run (production). For
// local testing, hit this endpoint manually:
//   curl -X POST -H "Authorization: Bearer $CRON_SECRET" \
//     http://localhost:4000/api/line/cron

import {
  runBillNotifications,
  runPendingReminders,
  type NotificationDeps,
} from "@/lib/line/notifications";
import { pushMessage } from "@/lib/line/client";
import { captureException } from "@/lib/monitoring";
import { getSupabaseServiceRoleClient } from "@/lib/supabase/service-role";

export const runtime = "nodejs";
export const maxDuration = 60;

function isAuthorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return false; // unconfigured = refuse to run

  const header = request.headers.get("authorization");
  if (header === `Bearer ${secret}`) return true;

  const url = new URL(request.url);
  return url.searchParams.get("secret") === secret;
}

/** Shared runner for GET (Vercel Cron) and POST (manual). */
async function handle(request: Request): Promise<Response> {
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

  const deps: NotificationDeps = {
    supabase,
    push: (toUserId, messages) => pushMessage(toUserId, messages),
    now: () => new Date(),
  };

  try {
    const bills = await runBillNotifications(deps);
    const pending = await runPendingReminders(deps);
    return Response.json({ ok: true, bills, pending });
  } catch (error) {
    console.error(
      JSON.stringify({
        scope: "line_cron",
        event: "cron_failed",
        timestamp: new Date().toISOString(),
        error: error instanceof Error ? error.message : String(error),
      })
    );
    await captureException(error, { path: "line_cron" });
    return Response.json(
      { error: "cron_failed" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request): Promise<Response> {
  return handle(request);
}

export async function GET(request: Request): Promise<Response> {
  return handle(request);
}
