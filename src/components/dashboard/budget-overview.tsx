import { TagsIcon } from "@pongpakbn/icons";
import { SectionCard, SectionCardLink, UsageMeter } from "@pongpakbn/ui";
import Link from "next/link";

import { BUDGET_STATUS_LABEL } from "@/components/budgets/budget-card";
import { EmptyState } from "@/components/shared/empty-state";
import { StatusBadge } from "@/components/shared/status-badge";
import { buttonVariants } from "@/components/ui/button";
import { getBudgetStatus } from "@/lib/finance-calc";
import { formatCurrency, formatCategory } from "@/lib/format";
import { BUDGET_STATUS_TONE } from "@/lib/status-tone";
import type { BudgetSummary } from "@/types/finance";
import { plural } from "@/lib/plural";

/**
 * This month's budgets on the home page, most-used first: the three categories closest to (or
 * over) their limit, plus the overall total. Budgets are edited on /budgets.
 */
export function BudgetOverview({ summaries, limit = 3 }: { summaries: BudgetSummary[]; limit?: number }) {
  if (!summaries.length) {
    return (
      <SectionCard title="This month’s budgets">
        <EmptyState
          size="sm"
          icon={<TagsIcon className="size-6" />}
          title="No budgets set this month"
          description="Set a limit for each category and this shows which ones are nearly used up"
          action={<Link href="/budgets" className={buttonVariants({ variant: "outline", size: "sm" })}>Set budgets</Link>}
        />
      </SectionCard>
    );
  }
  const totalBudget = summaries.reduce((sum, row) => sum + Math.round(row.budgetAmount * 100), 0) / 100;
  const totalSpent = summaries.reduce((sum, row) => sum + Math.round(row.spentAmount * 100), 0) / 100;
  const top = [...summaries].sort((a, b) => b.percentageUsed - a.percentageUsed || a.category.localeCompare(b.category, "th")).slice(0, limit);
  return (
    <SectionCard
      title="This month’s budgets"
     
      description={`${formatCurrency(totalSpent)} used of ${formatCurrency(totalBudget)}`}
      action={<SectionCardLink as={Link} href="/budgets" />}
    >
      {/* Side by side from md: a full-width row of one stacked list leaves the right half empty. */}
      <ul className="grid gap-x-8 gap-y-5 md:grid-cols-3">
        {top.map(row => {
          const status = getBudgetStatus(row.percentageUsed);
          return (
            <li key={row.category} className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium">{formatCategory(row.category)}</span>
                {/* Same badge words and tones as the budget cards on /budgets */}
                {status !== "ok" ? <StatusBadge tone={BUDGET_STATUS_TONE[status]}>{BUDGET_STATUS_LABEL[status]}</StatusBadge> : null}
              </div>
              <UsageMeter label={(row.percentageUsed) < 0 ? "Net refund" : "Used"} value={row.percentageUsed} max={100} />
              <p className="text-xs tabular-nums text-text-secondary">
                {row.remainingAmount < 0 ? "Over budget" : "Left"} {formatCurrency(Math.abs(row.remainingAmount))} of {formatCurrency(row.budgetAmount)}
              </p>
            </li>
          );
        })}
      </ul>
      {summaries.length > limit ? <p className="mt-4 text-xs text-text-secondary">and {plural(summaries.length - limit, "more category", "more categories")}</p> : null}
    </SectionCard>
  );
}
