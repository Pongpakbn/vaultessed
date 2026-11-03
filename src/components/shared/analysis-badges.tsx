import type { TransactionAnalysis } from "@/types/finance";
export function AnalysisBadges({ analysis }: { analysis?: TransactionAnalysis }) {
  if (!analysis) return null;
  return <span className="block text-xs text-muted-foreground">{[analysis.kind === "transfer" ? "โอนระหว่างบัญชีตัวเอง" : analysis.kind === "refund" ? "เงินคืน · หักรายจ่ายเดิม" : null, analysis.accountName].filter(Boolean).join(" · ")}</span>;
}
