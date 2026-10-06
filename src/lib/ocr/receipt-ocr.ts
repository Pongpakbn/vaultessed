// Receipt OCR — every provider sits behind ONE interface.
//
// The orchestrator (extractReceiptData) owns what providers must not
// each reimplement: timeout, a single retry, JSON extraction, and
// strict schema validation/normalization ("ห้ามเดา" — anything not
// clearly in the image becomes null). Providers only turn image bytes
// into a raw (JSON) string.
//
// Shared by every intake adapter (the Discord bot and the LINE
// webhook both compile this file). Portability rules: NO Next.js
// imports, NO "@/..." aliases — relative imports only.
//
// Privacy: the image bytes live only for the duration of the call and
// are dropped afterwards. Nothing about the image (bytes, base64,
// URL) is ever logged; the API key stays in the server environment.
//
// The Gemini provider sends the image to Google's API exactly once
// per attempt. On the free tier Google may use submitted content to
// improve their products — documented in the adapters' README; no
// retention opt-out exists on that tier.

import { CATEGORIES } from "../constants";
import { isRealIsoDate } from "../dates";

// ---------- Schema ----------

/** Strictly validated extraction — every field is trusted or null. */
export type ReceiptExtraction = {
  amount: number | null;
  merchantName: string | null;
  /** YYYY-MM-DD, or null when unreadable. */
  expenseDate: string | null;
  paymentMethod: string | null;
  /** A valid category from the shared list, or null (caller defaults). */
  category: string | null;
  /** 0–1. */
  confidence: number;
};

// ---------- Provider interface ----------

export type ReceiptOcrProviderContext = {
  /** Abort signal owned by the orchestrator's timeout. */
  signal: AbortSignal;
};

export type ReceiptOcrProvider = {
  readonly name: string;
  /** Sends the image and returns the provider's raw (JSON) text. */
  extract(
    buffer: Uint8Array,
    contentType: string,
    context: ReceiptOcrProviderContext
  ): Promise<string>;
};

// ---------- Errors ----------

export type ReceiptOcrErrorKind =
  | "not_configured"
  | "timeout"
  | "provider_error"
  | "bad_output";

export class ReceiptOcrError extends Error {
  readonly kind: ReceiptOcrErrorKind;

  constructor(kind: ReceiptOcrErrorKind, message: string) {
    super(message);
    this.name = "ReceiptOcrError";
    this.kind = kind;
  }
}

/** Narrows an unknown thrown value to ReceiptOcrError. */
export function isReceiptOcrError(
  error: unknown
): error is ReceiptOcrError {
  return error instanceof ReceiptOcrError;
}

// ---------- Limits ----------

export const OCR_TIMEOUT_MS = 30_000;
/** One retry — never more (free-tier quota friendly). */
export const OCR_RETRIES = 1;
/** An attempt with less time than this left is not started. */
const MIN_OCR_ATTEMPT_MS = 5_000;

const MAX_MERCHANT_LENGTH = 100;
const MAX_PAYMENT_METHOD_LENGTH = 30;

// ---------- Output normalization ----------

/** "185.50" | 185.5 | -3 | 0 → number > 0, or null. Never guessed. */
function toAmountOrNull(value: unknown): number | null {
  if (typeof value === "string") value = value.trim();
  const amount = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(amount) || amount <= 0) return null;
  return amount;
}

function toTrimmedOrNull(value: unknown, maxLength: number): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return trimmed.length > maxLength ? trimmed.slice(0, maxLength) : trimmed;
}

/** Confidence clamped into 0–1; anything unusable becomes 0. */
function toConfidence(value: unknown): number {
  const confidence = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(confidence)) return 0;
  return Math.min(1, Math.max(0, confidence));
}

/** Strict YYYY-MM-DD that is also a real calendar date, or null. */
function toIsoDateOrNull(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return isRealIsoDate(trimmed) ? trimmed : null;
}

/**
 * Validates/normalizes a parsed provider payload into
 * ReceiptExtraction. Values outside the rules degrade to null —
 * nothing is invented. An invalid/missing category becomes null (the
 * expense service then defaults it to "อื่น ๆ").
 */
export function normalizeExtraction(payload: unknown): ReceiptExtraction {
  const source = (payload ?? {}) as Record<string, unknown>;
  return {
    amount: toAmountOrNull(source.amount),
    merchantName: toTrimmedOrNull(source.merchantName, MAX_MERCHANT_LENGTH),
    expenseDate: toIsoDateOrNull(source.expenseDate),
    paymentMethod: toTrimmedOrNull(
      source.paymentMethod,
      MAX_PAYMENT_METHOD_LENGTH
    ),
    category:
      typeof source.category === "string" &&
      (CATEGORIES as readonly string[]).includes(source.category.trim())
        ? source.category.trim()
        : null,
    confidence: toConfidence(source.confidence),
  };
}

/** Accepts raw JSON, optionally wrapped in a ```json fence. */
function parseProviderJson(raw: string): unknown {
  const stripped = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "");
  try {
    return JSON.parse(stripped);
  } catch {
    throw new ReceiptOcrError("bad_output", "provider did not return JSON");
  }
}

// ---------- Orchestrator ----------

export type ExtractOptions = {
  /** Injectable provider — tests pass a fake; default is Gemini. */
  provider?: ReceiptOcrProvider;
  timeoutMs?: number;
  retries?: number;
  /** Epoch ms by which OCR must give up, retries included. Attempts are
   *  shortened to fit and skipped once too little time is left. */
  deadline?: number;
};

/**
 * Runs one provider attempt with a timeout; retries once (by default)
 * on timeout/provider/bad-output errors. The buffer is used for the
 * call only — no copy is retained after this function returns.
 */
export async function extractReceiptData(
  imageBuffer: Uint8Array,
  contentType: string,
  options: ExtractOptions = {}
): Promise<ReceiptExtraction> {
  const provider = options.provider ?? createGeminiProviderFromEnv();
  const timeoutMs = options.timeoutMs ?? OCR_TIMEOUT_MS;
  const attempts = (options.retries ?? OCR_RETRIES) + 1;

  let lastError: ReceiptOcrError = new ReceiptOcrError(
    "provider_error",
    "no attempt was made"
  );

  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    const attemptMs = Math.min(
      timeoutMs,
      (options.deadline ?? Infinity) - Date.now()
    );
    if (attemptMs < MIN_OCR_ATTEMPT_MS) {
      if (attempt === 1) {
        lastError = new ReceiptOcrError("timeout", "no time left for OCR");
      }
      break;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), attemptMs);
    try {
      const raw = await provider.extract(imageBuffer, contentType, {
        signal: controller.signal,
      });
      return normalizeExtraction(parseProviderJson(raw));
    } catch (error) {
      if (isReceiptOcrError(error)) {
        lastError = error;
        continue; // retry while attempts remain
      }
      if (error instanceof Error && error.name === "AbortError") {
        lastError = new ReceiptOcrError(
          "timeout",
          `OCR did not finish within ${attemptMs}ms`
        );
        continue;
      }
      lastError = new ReceiptOcrError(
        "provider_error",
        error instanceof Error ? error.message : String(error)
      );
    } finally {
      clearTimeout(timer);
    }
  }

  throw lastError;
}

// ---------- Environment ----------

/**
 * The OCR provider configuration. OCR_API_KEY is the canonical name;
 * GEMINI_API_KEY is honored as a legacy alias so existing .env files
 * keep working. Only provider "gemini" exists behind the interface.
 */
export function getOcrEnv(
  env: Record<string, string | undefined> = process.env
): { provider: string; apiKey: string | null; model: string | null } {
  const apiKey =
    env.OCR_API_KEY?.trim() || env.GEMINI_API_KEY?.trim() || "";
  const provider = env.OCR_PROVIDER?.trim() || "gemini";
  const model = env.GEMINI_MODEL?.trim() || null;
  return { provider, apiKey: apiKey || null, model };
}

// ---------- Gemini provider (the single concrete provider) ----------

/**
 * Default model — pinned, not a "-latest" alias: aliases can route to
 * a model that is temporarily overloaded (observed 2026-10-02 with
 * gemini-flash-latest returning 503 under "high demand"). Override
 * via GEMINI_MODEL.
 */
const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash";

const EXTRACTION_PROMPT = [
  "อ่านรูปใบเสร็จ/สลิปนี้แล้วตอบเป็น JSON เท่านั้น (ไม่มีข้อความอื่น) ตาม schema:",
  '{"amount": number|null, "merchantName": string|null, "expenseDate": "YYYY-MM-DD"|null, "paymentMethod": string|null, "category": string|null, "confidence": number}',
  `ค่าที่เป็นไปได้ของ category: ${CATEGORIES.join(", ")}`,
  "กฎสำคัญ: ใช้เฉพาะข้อมูลที่เห็นจริงในรูป — ถ้าไม่เห็นหรือไม่ชัดให้เป็น null ห้ามเดาห้ามสมมติ",
  "amount คือยอดรวมของใบเสร็จ, expenseDate เป็น YYYY-MM-DD, paymentMethod เช่น เงินสด/บัตรเครดิต/PromptPay, confidence คือความมั่นใจการอ่าน 0-1",
].join("\n");

type GeminiGenerateResponse = {
  candidates?: { content?: { parts?: { text?: string }[] } }[];
};

/**
 * Builds the Gemini provider from the server environment. The
 * canonical key name is OCR_API_KEY (GEMINI_API_KEY still works as a
 * legacy alias); OCR_PROVIDER must be "gemini" — the only provider
 * implemented behind the interface so far. Throws
 * ReceiptOcrError("not_configured") when the key is missing — the
 * adapter still runs, images just cannot be read.
 */
export function createGeminiProviderFromEnv(
  env: Record<string, string | undefined> = process.env
): ReceiptOcrProvider {
  const { provider, apiKey, model: modelOverride } = getOcrEnv(env);
  if (provider !== "gemini") {
    throw new ReceiptOcrError(
      "not_configured",
      `OCR_PROVIDER "${provider}" is not implemented — only "gemini" exists`
    );
  }
  if (!apiKey) {
    throw new ReceiptOcrError(
      "not_configured",
      "OCR_API_KEY is not set — receipt OCR is unavailable"
    );
  }
  const model = modelOverride || DEFAULT_GEMINI_MODEL;

  return {
    name: `gemini:${model}`,
    async extract(buffer, contentType, context) {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        {
          method: "POST",
          signal: context.signal,
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": apiKey, // header, not a query param
          },
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  { text: EXTRACTION_PROMPT },
                  {
                    inline_data: {
                      mime_type: contentType,
                      // Bytes → base64 for the one API call; the copy
                      // is dropped with the request. Never logged.
                      data: Buffer.from(buffer).toString("base64"),
                    },
                  },
                ],
              },
            ],
            generationConfig: {
              temperature: 0,
              responseMimeType: "application/json",
            },
          }),
        }
      );

      if (!response.ok) {
        // Status only — the body may echo the key, never log it.
        throw new ReceiptOcrError(
          "provider_error",
          `Gemini API failed (HTTP ${response.status})`
        );
      }

      const data = (await response.json()) as GeminiGenerateResponse;
      const text = data.candidates?.[0]?.content?.parts
        ?.map((part) => part.text ?? "")
        .join("");
      if (!text) {
        throw new ReceiptOcrError("bad_output", "Gemini returned no text");
      }
      return text;
    },
  };
}
