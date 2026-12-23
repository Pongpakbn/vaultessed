import { BANKS } from "../../lib/statements/types";
import type { BankCode } from "../../types/finance";

/**
 * Identity of one statement row: independent of edited categories/direction and isolated per account.
 * A UUID-shaped SHA-256 (version 5 style), so re-importing the same file never duplicates a row.
 */
export async function statementRowId(userId: string, fingerprint: string, key: string, bank: BankCode = "SCB"): Promise<string> {
  // SCB keeps its original prefix so files imported before other banks existed are still recognised.
  const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${BANKS[bank].idPrefix}:${userId}:${fingerprint}:${key}`)));
  bytes[6] = (bytes[6] & 15) | 80;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = [...bytes.slice(0, 16)].map((b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
