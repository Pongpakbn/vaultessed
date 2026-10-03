// POST|GET /api/notifications/cron/evening — the 13:05 UTC trigger
// (20:05 Bangkok): the daily summary. See src/jobs/cron-handler.ts.

import { handleNotificationsCronRequest } from "@/jobs/cron-handler";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: Request): Promise<Response> {
  return handleNotificationsCronRequest(request);
}

export async function GET(request: Request): Promise<Response> {
  return handleNotificationsCronRequest(request);
}
