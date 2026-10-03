// Asia/Bangkok date helpers (UTC+7, no DST) — no timezone library
// needed. The financial "today" for every intake channel (web,
// Discord, LINE) is the Bangkok calendar day, regardless of where
// the process runs.
//
// Portability rules (the Discord bot compiles this directly): NO
// Next.js imports, NO "@/..." aliases — relative/self-contained only.

const BANGKOK_DATE_FORMATTER = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Bangkok",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Today's date in Bangkok as YYYY-MM-DD (en-CA formats ISO-style). */
export function todayInBangkok(now: Date = new Date()): string {
  return BANGKOK_DATE_FORMATTER.format(now);
}

// hourCycle "h23" pins 00–23 (hour12:false alone can yield "24:00").
const BANGKOK_HOUR_FORMATTER = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Bangkok",
  hour: "2-digit",
  hourCycle: "h23",
});

/** The current hour of the day in Bangkok, 0–23. */
export function hourInBangkok(now: Date = new Date()): number {
  return Number(BANGKOK_HOUR_FORMATTER.format(now));
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Strict YYYY-MM-DD that is also a real calendar date
 * (2026-02-30 and 2026-13-01 are rejected).
 */
export function isRealIsoDate(value: string): boolean {
  if (!ISO_DATE_RE.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const probe = new Date(Date.UTC(year, month - 1, day));
  return (
    probe.getUTCFullYear() === year &&
    probe.getUTCMonth() === month - 1 &&
    probe.getUTCDate() === day
  );
}

/** Formats a YYYY-MM-DD date as DD/MM/YYYY for Thai display. */
export function formatThaiDate(isoDate: string): string {
  const [year, month, day] = isoDate.split("-");
  return `${day}/${month}/${year}`;
}
