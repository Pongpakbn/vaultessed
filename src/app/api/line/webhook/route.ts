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
  LOADING_SECONDS,
  OCR_ATTEMPT_TIMEOUT_MS,
  REPLY_BUDGET_MS,
  claimWebhookEvents,
  processLineEvents,
  verifyWebhookRequest,
  type LineWebhookDeps,
} from "@/lib/line/webhook-handler";
import {
  downloadMessageContent,
  replyMessage,
  startLoadingAnimation,
} from "@/lib/line/client";
import { extractReceiptData } from "@/lib/ocr/receipt-ocr";
import { getSupabaseServiceRoleClient } from "@/lib/supabase/service-role";

// Webhook code uses Node crypto and Buffer — pin the Node runtime.
export const runtime = "nodejs";
// The 200 goes out immediately; this budget covers the after() work.
// Image handling is held to REPLY_BUDGET_MS (50s) inside it, so every
// event is answered before the platform kills the function.
export const maxDuration = 60;

/** Real dependencies; tests drive processLineEvents with fakes. */
function buildWebhookDeps(receivedAt: number): LineWebhookDeps {
  let supabase: ReturnType<typeof getSupabaseServiceRoleClient> | null = null;
  try {
    supabase = getSupabaseServiceRoleClient();
  } catch {
    supabase = null; // events degrade to a graceful error reply
  }
  return {
    reply: (replyToken, messages) => replyMessage(replyToken, messages),
    showLoading: (lineUserId) =>
      startLoadingAnimation(lineUserId, LOADING_SECONDS),
    downloadContent: (messageId, timeoutMs) =>
      downloadMessageContent(messageId, { timeoutMs }),
    extractImage: (bytes, contentType, deadline) =>
      extractReceiptData(bytes, contentType, {
        deadline,
        timeoutMs: OCR_ATTEMPT_TIMEOUT_MS,
      }),
    supabase,
    appUrl: process.env.NEXT_PUBLIC_APP_URL?.trim() ?? "",
    now: () => new Date(),
    deadline: receivedAt + REPLY_BUDGET_MS,
  };
}

export async function POST(request: Request): Promise<Response> {
  const receivedAt = Date.now();
  // Raw body first — the signature is computed over these exact bytes.
  const rawBody = await request.text();
  const signature = request.headers.get(LINE_SIGNATURE_HEADER);

  const check = verifyWebhookRequest(rawBody, signature);
  if (check.status !== 200) {
    return new Response(null, { status: check.status });
  }

  if (check.events.length > 0) {
    const deps = buildWebhookDeps(receivedAt);
    // Claim before the 200 goes out: overlapping redeliveries then
    // race on the webhook_event_log primary key and one wins.
    const claimed = await claimWebhookEvents(deps.supabase, check.events);
    if (claimed.length > 0) {
      after(async () => {
        await processLineEvents(claimed, deps);
      });
    }
  }

  // 200 always (post-verification) — errors are redelivered by LINE
  // otherwise, and the dedup guard would just skip them again.
  return new Response(null, { status: 200 });
}
