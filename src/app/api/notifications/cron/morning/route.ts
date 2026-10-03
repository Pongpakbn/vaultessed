// POST|GET /api/notifications/cron/morning — the 02:05 UTC trigger
// (09:05 Bangkok): monthly summary (1st only), bill reminders, budget
// warnings, pending-receipt reminders. See src/jobs/cron-handler.ts.

import { handleNotificationsCronRequest } from "@/jobs/cron-handler";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: Request): Promise<Response> {
  return handleNotificationsCronRequest(request);
}

export async function GET(request: Request): Promise<Response> {
  return handleNotificationsCronRequest(request);
}
