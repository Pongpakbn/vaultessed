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

/** Same direction, calendar date and satang amount is a warning, never proof.
 * Exact identities from this PDF are handled separately by the importer. */
export async function findStatementDuplicates(
  fingerprint: string,
  rows: ImportableStatementRow[],
  bank: BankCode = "SCB",
): Promise<StatementDuplicates> {
  if (!rows.length) return {};
  const res = await api.statements.duplicates.$post({ json: { fingerprint, bank, rows: rows.map(({ key, date, amount, direction }) => ({ key, date, amount, direction })) } });
  if (!res.ok) {
    const error = await toApiError(res);
    throw new Error(error.status === 401 ? "กรุณาเข้าสู่ระบบก่อนตรวจรายการซ้ำ" : error.message);
  }
  return res.json();
}
