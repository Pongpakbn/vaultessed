// Structured logging — one JSON object per line so a process manager
// (systemd, Docker, PM2…) can parse and filter events.
//
// Field rules:
//   • ids (interaction/message/expense/user), statuses, durations and
//     error kinds are fine
//   • NEVER tokens/keys, image bytes, full attachment URLs (they carry
//     signed CDN params), or financial details (amounts/merchants)

export type LogFields = Record<string, unknown>;

function serialize(
  event: string,
  fields: LogFields
): string {
  return JSON.stringify({ event, timestamp: new Date().toISOString(), ...fields });
}

/** Informational event → stdout. */
export function logEvent(event: string, fields: LogFields = {}): void {
  console.log(serialize(event, fields));
}

/** Failure event → stderr (same shape, distinct stream). */
export function logFailure(event: string, fields: LogFields = {}): void {
  console.error(serialize(event, fields));
}

/** An unknown thrown value as a safe {name, message} pair. */
export function describeThrowable(error: unknown): {
  name: string;
  message: string;
} {
  return {
    name: error instanceof Error ? error.name : typeof error,
    message: error instanceof Error ? error.message : String(error),
  };
}

/** Milliseconds between two performance.now() captures. */
export function durationMs(startedAt: number): number {
  return Math.round(performance.now() - startedAt);
}
