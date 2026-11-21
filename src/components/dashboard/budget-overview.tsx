import { TagsIcon } from "@pongpakbn/icons";
import Link from "next/link";

import { BudgetProgress } from "@/components/budgets/budget-progress";
import { EmptyState } from "@/components/shared/empty-state";
import { SectionCard, SectionLink } from "@/components/shared/section-card";
import { StatusBadge } from "@/components/shared/status-badge";
import { buttonVariants } from "@/components/ui/button";
import { getBudgetStatus } from "@/lib/finance-calc";
import { formatCurrency } from "@/lib/format";
import type { BudgetSummary } from "@/types/finance";

/**
 * This month's budgets on the home page, most-used first: the three categories closest to (or
 * over) their limit, plus the overall total. Budgets are edited on /budgets.
 */
export function BudgetOverview({ summaries, limit = 3 }: { summaries: BudgetSummary[]; limit?: number }) {
  if (!summaries.length) {
    return (
      <SectionCard title="งบเดือนนี้" titleId="budget-overview-title">
        <EmptyState
          size="sm"
          icon={<TagsIcon className="size-6" />}
          title="ยังไม่ได้ตั้งงบเดือนนี้"
          description="กำหนดวงเงินรายหมวด แล้วหน้านี้จะบอกว่าหมวดไหนใกล้หมด"
          action={<Link href="/budgets" className={buttonVariants({ variant: "outline", size: "sm" })}>ตั้งงบประมาณ</Link>}
        />
      </SectionCard>
    );
  }
  const totalBudget = summaries.reduce((sum, row) => sum + Math.round(row.budgetAmount * 100), 0) / 100;
  const totalSpent = summaries.reduce((sum, row) => sum + Math.round(row.spentAmount * 100), 0) / 100;
  const top = [...summaries].sort((a, b) => b.percentageUsed - a.percentageUsed || a.category.localeCompare(b.category, "th")).slice(0, limit);
  return (
    <SectionCard
      title="งบเดือนนี้"
      titleId="budget-overview-title"
      description={`ใช้ไป ${formatCurrency(totalSpent)} จาก ${formatCurrency(totalBudget)}`}
      action={<SectionLink href="/budgets" />}
    >
      <ul className="space-y-4">
        {top.map(row => {
          const status = getBudgetStatus(row.percentageUsed);
          return (
            <li key={row.category} className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium">{row.category}</span>
                {status !== "ok" ? <StatusBadge tone={row.percentageUsed > 100 ? "danger" : "warning"}>{row.percentageUsed > 100 ? "เกินงบ" : "ใกล้หมด"}</StatusBadge> : null}
              </div>
              <BudgetProgress percent={row.percentageUsed} status={status} />
              <p className="text-xs tabular-nums text-text-secondary">
                {row.remainingAmount < 0 ? "เกินวงเงิน" : "เหลือ"} {formatCurrency(Math.abs(row.remainingAmount))} จาก {formatCurrency(row.budgetAmount)}
              </p>
            </li>
          );
        })}
      </ul>
      {summaries.length > limit ? <p className="mt-4 text-xs text-text-secondary">และอีก {summaries.length - limit} หมวด</p> : null}
    </SectionCard>
  );
}
