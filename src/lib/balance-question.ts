import { toBangkokISODate } from "@/lib/finance-calc";
import type { FinancialSettings, TransactionAnalysis } from "@/types/finance";

/** "auto" = not sure: safe to spend then takes the expense off, to be careful. */
export type BalanceAnswer = TransactionAnalysis["balanceTreatment"];
type TypedBalance = Pick<FinancialSettings, "balanceSource" | "balanceAsOf">;

/** An entry of the day the balance was typed in, without a time, may have happened before or after it. */
export function needsBalanceAnswer(entry: { date: string; time: string }, settings: TypedBalance | null): boolean {
  if (!settings || settings.balanceSource === "accounts" || entry.time) return false;
  return entry.date === toBangkokISODate(new Date(settings.balanceAsOf));
}

/** The answer already saved on an entry. One given for an older balance does not count for this one. */
export function savedBalanceAnswer(analysis: TransactionAnalysis | undefined, settings: TypedBalance | null): BalanceAnswer {
  if (!settings || !analysis?.balanceAnchor || Date.parse(analysis.balanceAnchor) !== Date.parse(settings.balanceAsOf)) return "auto";
  return analysis.balanceTreatment;
}
