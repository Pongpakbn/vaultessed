// POST /api/line/webhook — LINE Messaging API entry point.
//
// LINE Official Account → LINE platform → this route → finance
// adapter → Supabase → dashboard.
//
// Ordering rules (spec):
//   1. read the RAW body + x-line-signature — never parse first,
//      the HMAC must cover the bytes exactly as LINE sent them,
//   2. bad signature → 401, nothing is processed,
//   3. LINE's verification ping (no events) → plain 200,
//   4. everything else → 200 immediately, then the slow half
//      (image download, OCR, DB writes, replies) runs in after() so
//      OCR latency can never blow LINE's webhook timeout.
//
// The route itself stays thin: verification/dedup and event
// processing live in @/lib/line/webhook-handler (unit-tested there).

import { after } from "next/server";

import {
  LINE_SIGNATURE_HEADER,
  processLineEvents,
  verifyWebhookRequest,
  type LineWebhookDeps,
} from "@/lib/line/webhook-handler";
import { downloadMessageContent, pushMessage, replyMessage } from "@/lib/line/client";
import { extractReceiptData } from "@/lib/ocr/receipt-ocr";
import { getSupabaseServiceRoleClient } from "@/lib/supabase/service-role";

// Webhook code uses Node crypto and Buffer — pin the Node runtime.
export const runtime = "nodejs";
// The 200 goes out immediately; this budget covers the after() work
// (image download + OCR worst case ~60s) on serverless platforms.
export const maxDuration = 60;

/** Real dependencies; tests drive processLineEvents with fakes. */
function buildWebhookDeps(): LineWebhookDeps {
  let supabase: ReturnType<typeof getSupabaseServiceRoleClient> | null = null;
  try {
    supabase = getSupabaseServiceRoleClient();
  } catch {
    supabase = null; // events degrade to a graceful error reply
  }
  // Temporary production diagnostic: the Supabase pair has been
  // failing on Vercel while working locally — log which host the
  // runtime sees (the URL is public-by-design; never the key).
  // TODO: remove once the env mismatch is fixed.
  console.info(
    JSON.stringify({
      scope: "line_webhook",
      event: "env_check",
      timestamp: new Date().toISOString(),
      supabaseHost: (() => {
        try {
          return new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").host;
        } catch {
          return null;
        }
      })(),
      hasServiceKey: Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()),
    })
  );
  return {
    reply: (replyToken, messages) => replyMessage(replyToken, messages),
    debugPush: (userId, text) =>
      pushMessage(userId, [{ type: "text", text }]).then(() => undefined),
    downloadContent: (messageId) => downloadMessageContent(messageId),
    extractImage: (bytes, contentType) =>
      extractReceiptData(bytes, contentType),
    supabase,
    appUrl: process.env.NEXT_PUBLIC_APP_URL?.trim() ?? "",
    now: () => new Date(),
  };
}

export async function POST(request: Request): Promise<Response> {
  // Raw body first — the signature is computed over these exact bytes.
  const rawBody = await request.text();
  const signature = request.headers.get(LINE_SIGNATURE_HEADER);

  const check = verifyWebhookRequest(rawBody, signature);
  if (check.status !== 200) {
    return new Response(null, { status: check.status });
  }

  if (check.events.length > 0) {
    const deps = buildWebhookDeps();
    after(async () => {
      await processLineEvents(check.events, deps);
    });
  }

  // 200 always (post-verification) — errors are redelivered by LINE
  // otherwise, and the dedup guard would just skip them again.
  return new Response(null, { status: 200 });
}
