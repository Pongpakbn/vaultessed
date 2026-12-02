// Asia/Bangkok date helpers (UTC+7, no DST) — no timezone library
// needed. The financial "today" is the Bangkok calendar day,
// regardless of where the process runs.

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
