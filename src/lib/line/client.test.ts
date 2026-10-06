// LINE API client tests with an injected fake fetch — no network.
// The access token must only ever appear in the Authorization header.

import { describe, expect, it } from "vitest";

import {
  downloadMessageContent,
  getLineEnv,
  isLineApiError,
  MAX_IMAGE_BYTES,
  replyMessage,
  startLoadingAnimation,
} from "./client";

const ENV = {
  channelSecret: "secret",
  channelAccessToken: "token",
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

type CapturedRequest = { url: string; init: RequestInit };

function fakeFetch(captured: CapturedRequest[], response: () => Response) {
  return (async (url: string | URL | Request, init?: RequestInit) => {
    captured.push({ url: String(url), init: init ?? {} });
    return response();
  }) as unknown as typeof fetch;
}

describe("getLineEnv", () => {
  it("reads both credentials, ignoring blank values", () => {
    expect(
      getLineEnv({
        LINE_CHANNEL_SECRET: "secret",
        LINE_CHANNEL_ACCESS_TOKEN: "token",
      })
    ).toEqual(ENV);
    expect(
      getLineEnv({
        LINE_CHANNEL_SECRET: "s",
        LINE_CHANNEL_ACCESS_TOKEN: " ",
      })
    ).toBeNull();
    expect(getLineEnv({})).toBeNull();
  });
});

describe("replyMessage", () => {
  it("sends the reply token + messages with the Bearer token", async () => {
    const captured: CapturedRequest[] = [];
    await replyMessage(
      "rt-1",
      [{ type: "text", text: "บันทึกรายจ่ายแล้ว" }],
      { fetch: fakeFetch(captured, () => jsonResponse({})), env: ENV }
    );

    expect(captured).toHaveLength(1);
    expect(captured[0].url).toBe("https://api.line.me/v2/bot/message/reply");
    expect(captured[0].init.method).toBe("POST");
    expect((captured[0].init.headers as Record<string, string>).Authorization).toBe(
      "Bearer token"
    );
    expect(JSON.parse(String(captured[0].init.body))).toEqual({
      replyToken: "rt-1",
      messages: [{ type: "text", text: "บันทึกรายจ่ายแล้ว" }],
    });
  });

  it("throws a typed http_error on a non-2xx reply (status only)", async () => {
    await expect(
      replyMessage("rt-1", [{ type: "text", text: "x" }], {
        fetch: fakeFetch([], () => jsonResponse({}, 400)),
        env: ENV,
      })
    ).rejects.toSatisfy((error: unknown) =>
      isLineApiError(error) &&
      error.kind === "http_error" &&
      error.message.includes("400") &&
      !error.message.includes("token")
    );
  });

  it("throws not_configured without any request when env is missing", async () => {
    const captured: CapturedRequest[] = [];
    await expect(
      replyMessage("rt-1", [{ type: "text", text: "x" }], {
        fetch: fakeFetch(captured, () => jsonResponse({})),
      })
    ).rejects.toSatisfy((error: unknown) =>
      isLineApiError(error) && error.kind === "not_configured"
    );
    expect(captured).toHaveLength(0);
  });

  it("maps an aborted request to a timeout error", async () => {
    const aborting = (async () => {
      const error = new Error("aborted");
      error.name = "AbortError";
      throw error;
    }) as unknown as typeof fetch;
    await expect(
      replyMessage("rt-1", [{ type: "text", text: "x" }], {
        fetch: aborting,
        env: ENV,
        timeoutMs: 5,
      })
    ).rejects.toSatisfy((error: unknown) =>
      isLineApiError(error) && error.kind === "timeout"
    );
  });
});

describe("downloadMessageContent", () => {
  function imageResponse(
    bytes: Uint8Array,
    contentType: string,
    headers: Record<string, string> = {}
  ): Response {
    return new Response(bytes as unknown as BodyInit, {
      status: 200,
      headers: { "Content-Type": contentType, ...headers },
    });
  }

  it("returns the bytes with the exact content type", async () => {
    const bytes = new Uint8Array([1, 2, 3]);
    const captured: CapturedRequest[] = [];
    const content = await downloadMessageContent("msg-1", {
      fetch: fakeFetch(captured, () => imageResponse(bytes, "image/jpeg")),
      env: ENV,
    });
    expect(content.contentType).toBe("image/jpeg");
    expect(Array.from(content.bytes)).toEqual([1, 2, 3]);
    // Content endpoints live on api-data.line.me — api.line.me 404s.
    expect(captured[0].url).toBe(
      "https://api-data.line.me/v2/bot/message/msg-1/content"
    );
  });

  it("rejects unsupported content types (bad_content)", async () => {
    await expect(
      downloadMessageContent("msg-1", {
        fetch: fakeFetch([], () => imageResponse(new Uint8Array(), "video/mp4")),
        env: ENV,
      })
    ).rejects.toSatisfy((error: unknown) =>
      isLineApiError(error) && error.kind === "bad_content"
    );
  });

  it("rejects a declared content-length over the cap before reading", async () => {
    await expect(
      downloadMessageContent("msg-1", {
        fetch: fakeFetch([], () =>
          imageResponse(new Uint8Array(), "image/png", {
            "Content-Length": String(MAX_IMAGE_BYTES + 1),
          })
        ),
        env: ENV,
      })
    ).rejects.toSatisfy((error: unknown) =>
      isLineApiError(error) && error.kind === "bad_content"
    );
  });

  it("rejects a body over the cap even without content-length", async () => {
    await expect(
      downloadMessageContent("msg-1", {
        fetch: fakeFetch(
          [],
          () => imageResponse(new Uint8Array(MAX_IMAGE_BYTES + 1), "image/png")
        ),
        env: ENV,
      })
    ).rejects.toSatisfy((error: unknown) =>
      isLineApiError(error) && error.kind === "bad_content"
    );
  });

  it("propagates LINE server errors as http_error", async () => {
    await expect(
      downloadMessageContent("msg-1", {
        fetch: fakeFetch([], () => jsonResponse({}, 404)),
        env: ENV,
      })
    ).rejects.toSatisfy((error: unknown) =>
      isLineApiError(error) && error.kind === "http_error"
    );
  });
});

describe("startLoadingAnimation", () => {
  it("asks LINE to show the typing animation in the user's chat", async () => {
    const captured: CapturedRequest[] = [];
    await startLoadingAnimation("U123", 50, {
      fetch: fakeFetch(captured, () => jsonResponse({}, 202)),
      env: ENV,
    });
    expect(captured).toHaveLength(1);
    expect(captured[0].url).toBe("https://api.line.me/v2/bot/chat/loading/start");
    expect(captured[0].init.method).toBe("POST");
    expect(JSON.parse(String(captured[0].init.body))).toEqual({
      chatId: "U123",
      loadingSeconds: 50,
    });
  });

  it("throws a typed http_error when LINE refuses", async () => {
    await expect(
      startLoadingAnimation("U123", 50, {
        fetch: fakeFetch([], () => jsonResponse({}, 400)),
        env: ENV,
      })
    ).rejects.toSatisfy((error) => isLineApiError(error) && error.kind === "http_error");
  });
});
