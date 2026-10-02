// Error monitoring — one capture point for the webhook, cron job and
// any future server path. Dependency-free by design:
//
//   • ALWAYS: a structured console.error line (the platform's log is
//     the local source of truth).
//   • OPTIONALLY: a minimal Sentry "store" envelope when SENTRY_DSN
//     is configured — no SDK, no client-bundle impact, no DSN = no
//     network. Send failures are swallowed: monitoring must never
//     take the product down.
//
// Sensitive data is scrubbed BEFORE anything is logged or sent:
//   • object keys containing secret/token/password/authorization/
//     api-key are replaced with "[redacted]" at any depth,
//   • "Bearer <token>" fragments inside message strings are masked,
//   • messages are capped in length.
// Images and financial values never enter this path by construction
// (callers pass event kinds and error objects only).

// ---------- Scrubbing ----------

const SENSITIVE_KEY_RE = /(secret|token|password|authorization|api[-_]?key)/i;
const BEARER_RE = /bearer\s+[a-z0-9._~+/=-]+/gi;
const MAX_MESSAGE_LENGTH = 500;

/** Deep-copies a value with sensitive keys redacted. */
export function scrubValue(value: unknown, depth = 0): unknown {
  if (depth > 6) return "[max-depth]";
  if (Array.isArray(value)) {
    return value.map((item) => scrubValue(item, depth + 1));
  }
  if (value && typeof value === "object") {
    const source = value as Record<string, unknown>;
    const result: Record<string, unknown> = {};
    for (const [key, nested] of Object.entries(source)) {
      result[key] = SENSITIVE_KEY_RE.test(key)
        ? "[redacted]"
        : scrubValue(nested, depth + 1);
    }
    return result;
  }
  return value;
}

/** Masks Bearer tokens and caps length for safe logging. */
export function scrubMessage(message: string): string {
  const masked = message.replace(BEARER_RE, "bearer [redacted]");
  return masked.length > MAX_MESSAGE_LENGTH
    ? `${masked.slice(0, MAX_MESSAGE_LENGTH)}…`
    : masked;
}

// ---------- Capture ----------

export type MonitoringOptions = {
  /** Injectable fetch — tests pass a fake. */
  fetch?: typeof fetch;
  /** Injectable DSN — defaults to the environment. */
  dsn?: string;
};

type SentryTarget = { url: string; key: string; projectId: string };

/** Parses https://<key>@o<org>.ingest.sentry.io/<project> */
function parseDsn(dsn: string): SentryTarget | null {
  const match = dsn.match(/^https:\/\/([^@]+)@([^/]+)\/(\d+)$/);
  if (!match) return null;
  const [, key, host, projectId] = match;
  return {
    url: `https://${host}/api/${projectId}/store/?sentry_version=7&sentry_key=${key}`,
    key,
    projectId,
  };
}

/**
 * Captures an exception: structured local log + optional Sentry
 * envelope. NEVER throws — a monitoring failure must not break the
 * feature it observes.
 */
export async function captureException(
  error: unknown,
  context: Record<string, unknown> = {},
  options: MonitoringOptions = {}
): Promise<void> {
  const message = scrubMessage(
    error instanceof Error ? `${error.name}: ${error.message}` : String(error)
  );
  const stack =
    error instanceof Error && error.stack
      ? scrubMessage(error.stack)
      : undefined;

  const contextScrubbed = scrubValue(context) as Record<string, unknown>;

  // Local truth — ids/kinds only by caller contract.
  console.error(
    JSON.stringify({
      scope: "monitoring",
      event: "exception",
      timestamp: new Date().toISOString(),
      message,
      context: contextScrubbed,
    })
  );

  const dsn = options.dsn ?? process.env.SENTRY_DSN?.trim();
  if (!dsn) return; // no sink configured — console line is enough

  const target = parseDsn(dsn);
  if (!target) {
    console.error(
      JSON.stringify({
        scope: "monitoring",
        event: "dsn_invalid",
        timestamp: new Date().toISOString(),
      })
    );
    return;
  }

  try {
    const doFetch = options.fetch ?? fetch;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5_000);
    try {
      await doFetch(target.url, {
        method: "POST",
        signal: controller.signal,
        headers: {
          "Content-Type": "application/json",
          "X-Sentry-Auth": `Sentry sentry_key=${target.key}, sentry_version=7, sentry_client=finance-dashboard/0.1`,
        },
        body: JSON.stringify({
          timestamp: new Date().toISOString(),
          platform: "javascript",
          level: "error",
          environment: process.env.NODE_ENV ?? "development",
          message,
          ...(stack ? { exception: { values: [{ type: "Error", value: message, stacktrace: { frames: [] } }] } } : {}),
          extra: contextScrubbed,
        }),
      });
    } finally {
      clearTimeout(timer);
    }
  } catch {
    // Swallowed by contract — the console line above already recorded
    // the exception locally.
  }
}
