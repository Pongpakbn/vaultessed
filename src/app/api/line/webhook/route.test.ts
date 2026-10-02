// Route wiring tests — the HTTP contract around the (separately
// tested) webhook handler: raw-body signature gate, verification
// ping, and after()-registration for real events. next/server is
// mocked so no real after() runtime is needed.

import { beforeEach, describe, expect, it, vi } from "vitest";

import { after } from "next/server";

import { computeLineSignature } from "@/lib/line/signature";
import { clearSeenWebhookEvents } from "@/lib/line/webhook-events";
import { POST } from "./route";

vi.mock("next/server", () => ({
  after: vi.fn(),
}));

const SECRET = "test-channel-secret";

const afterMock = vi.mocked(after);

function webhookRequest(
  body: string,
  signature: string | null
): Request {
  const headers = new Headers({ "Content-Type": "application/json" });
  if (signature) headers.set("x-line-signature", signature);
  return new Request("http://localhost:4000/api/line/webhook", {
    method: "POST",
    body: body,
    headers,
  });
}

beforeEach(() => {
  afterMock.mockReset();
  vi.stubEnv("LINE_CHANNEL_SECRET", SECRET);
  vi.stubEnv("LINE_CHANNEL_ACCESS_TOKEN", "token");
  clearSeenWebhookEvents();
});

describe("POST /api/line/webhook", () => {
  it("replies 401 for a bad signature and schedules nothing", async () => {
    const response = await POST(
      webhookRequest('{"events":[]}', "not-a-valid-signature")
    );
    expect(response.status).toBe(401);
    expect(afterMock).not.toHaveBeenCalled();
  });

  it("replies 200 for LINE's verification ping without scheduling work", async () => {
    const body = JSON.stringify({ destination: "Ubot", events: [] });
    const response = await POST(
      webhookRequest(body, computeLineSignature(body, SECRET))
    );
    expect(response.status).toBe(200);
    expect(afterMock).not.toHaveBeenCalled();
  });

  it("replies 200 immediately for a signed event and defers processing", async () => {
    const body = JSON.stringify({
      events: [
        {
          type: "message",
          replyToken: "rt-1",
          webhookEventId: "evt-route-1",
          timestamp: 1759400000000,
          source: { type: "user", userId: "U123" },
          message: { id: "msg-1", type: "text", text: "อาหาร 120" },
        },
      ],
    });
    const response = await POST(
      webhookRequest(body, computeLineSignature(body, SECRET))
    );
    expect(response.status).toBe(200);
    expect(afterMock).toHaveBeenCalledTimes(1);
    // The deferred callback itself (processLineEvents with real deps)
    // is covered by the webhook-handler suite — not executed here, as
    // it would hit the real Supabase/LINE clients.
  });

  it("replies 401 when the signature header is absent", async () => {
    const response = await POST(webhookRequest('{"events":[]}', null));
    expect(response.status).toBe(401);
  });
});
