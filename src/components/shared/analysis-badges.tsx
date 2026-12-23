import type { TransactionAnalysis } from "@/types/finance";

/** One short line about how a row was analysed: transfer or refund, then the account. Null when there is nothing to say. */
export function analysisSummary(analysis?: TransactionAnalysis): string | null {
  if (!analysis) return null;
  return [analysis.kind === "transfer" ? "Transfer between own accounts" : analysis.kind === "refund" ? "Refund · lowers the original expense" : null, analysis.accountName].filter(Boolean).join(" · ") || null;
}

export function AnalysisBadges({ analysis }: { analysis?: TransactionAnalysis }) {
  if (!analysis) return null;
  return <span className="block text-xs text-text-secondary">{analysisSummary(analysis)}</span>;
}
