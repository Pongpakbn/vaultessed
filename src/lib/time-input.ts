/**
 * 24-hour time typing helpers for TimeField. The browser's own time input shows
 * "02:03:31 PM" for some locales, which does not match the Thai date next to it.
 */

/** Keeps the digits typed so far and lays them out as HH:mm or HH:mm:ss. */
export function formatTimeDigits(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 6);
  const parts = [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4, 6)].filter(Boolean);
  return parts.join(":");
}

/**
 * Returns a valid "HH:mm" or "HH:mm:ss" string, or null when the text is not
 * a complete time. Seconds are optional; every part must be two digits.
 */
export function parseTimeInput(text: string): string | null {
  const match = /^(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(text.trim());
  if (!match) return null;
  const [, hours, minutes, seconds] = match;
  if (Number(hours) > 23 || Number(minutes) > 59 || (seconds !== undefined && Number(seconds) > 59)) return null;
  return seconds === undefined ? `${hours}:${minutes}` : `${hours}:${minutes}:${seconds}`;
}
