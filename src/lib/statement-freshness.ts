// How fresh the bank figures are. A bank balance only moves when a statement is imported, so the home page says
// which day it is read up to and nudges once that is more than a week old.

export const STATEMENT_STALE_DAYS = 7;

const DAY_MS = 86_400_000;

/** Whole days from the statement's last row to today (both YYYY-MM-DD). Never negative. */
export function statementAgeDays(statementDate: string, todayISO: string): number {
  const days = Math.round((Date.parse(`${todayISO}T00:00:00Z`) - Date.parse(`${statementDate}T00:00:00Z`)) / DAY_MS);
  return Math.max(0, days);
}

/** True when the newest statement row is more than STATEMENT_STALE_DAYS old. */
export const isStatementStale = (statementDate: string, todayISO: string) => statementAgeDays(statementDate, todayISO) > STATEMENT_STALE_DAYS;
