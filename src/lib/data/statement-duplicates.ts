import { api, toApiError } from "@/lib/api-client";
import type { BankCode } from "@/types/finance";
import type { ImportableStatementRow } from "./statement-import";

export type DuplicateCandidate = {
  id: string;
  date: string;
  amount: number;
  description: string;
  source: string;
};
export type StatementDuplicates = Record<string, DuplicateCandidate[]>;

/** Statement rows already in the records (same direction, date, satang amount and, when both have one, minute), each
 * record counted once. The keys of the result are rows the import leaves out. */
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
