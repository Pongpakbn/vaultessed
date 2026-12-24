import { api, toApiError } from "@/lib/api-client";
import type { BankCode } from "@/types/finance";
import type { ImportableStatementRow } from "./statement-import";

export type DuplicateCandidate = {
  id: string;
  date: string;
  amount: number;
  description: string;
  source: string;
  /** This very statement row, saved by an earlier import of the file. */
  sameFile: boolean;
  /** Recorded as paid in cash. */
  cash: boolean;
  /** Still waiting for review. */
  pending: boolean;
};
export type StatementDuplicates = Record<string, DuplicateCandidate[]>;

/** Saved by an earlier import of this file: the import skips it. */
export const isFromSameFile = (found: DuplicateCandidate[] | undefined) => !!found?.some(match => match.sameFile);
/** Matches only an entry recorded as cash: the row stays selected, with a note in case the payment method is wrong. */
export const isCashMatch = (found: DuplicateCandidate[] | undefined) => !!found?.length && found.every(match => match.cash);
/** Only looks like an entry in the records: the user decides whether to keep both. */
export const isPossibleDuplicate = (found: DuplicateCandidate[] | undefined) => !!found?.length && !isFromSameFile(found) && !isCashMatch(found);

/** The rows among `keys` that now match an entry the review had not shown for them, so the user has not decided on it.
 * A cash entry never takes a row out of the selection. */
export const unseenDuplicateKeys = (keys: string[], shown: StatementDuplicates, latest: StatementDuplicates): string[] =>
  keys.filter(key => latest[key]?.some(match => !match.cash && !shown[key]?.some(seen => seen.id === match.id)));

/** Statement rows that are or may be in the records (same direction, date, satang amount and, when both have one,
 * minute), each record counted once. Send every row of the file: with only some of them, a record that belongs to a row
 * left out would be matched to another one. */
export async function findStatementDuplicates(
  fingerprint: string,
  rows: ImportableStatementRow[],
  bank: BankCode = "SCB",
): Promise<StatementDuplicates> {
  if (!rows.length) return {};
  const res = await api.statements.duplicates.$post({ json: { fingerprint, bank, rows: rows.map(({ key, date, amount, direction, occurredAt }) => ({ key, date, amount, direction, ...(occurredAt ? { occurredAt } : {}) })) } });
  if (!res.ok) {
    const error = await toApiError(res);
    throw new Error(error.status === 401 ? "Please sign in before checking for duplicates" : error.message);
  }
  return res.json();
}
