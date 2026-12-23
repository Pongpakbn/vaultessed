"use client";

import { BellIcon, CardsIcon, ChevronRightIcon, ClockIcon, TagsIcon } from "@pongpakbn/icons";
import { Popover, PopoverContent, PopoverTrigger } from "@pongpakbn/ui";
import { LockedLink as Link } from "@/components/layout/navigation-lock";
import type { ReactNode } from "react";

import { EmptyState } from "@/components/shared/empty-state";
import { ListLoadingRows } from "@/components/shared/list-page";
import { Button } from "@/components/ui/button";
import { useDashboardSource } from "@/hooks/use-dashboard-source";
import { useTransferSuggestions } from "@/hooks/use-transfer-suggestions";
import { unassignedThisMonth, homeTabAccounts } from "@/lib/home-account-view";
import { sortAccounts } from "@/lib/account-kinds";
import { expenseCategory, isInternalTransfer } from "@/lib/transaction-analysis";
import { transferSuggestionCount } from "@/lib/transfer-matching";
import { plural } from "@/lib/plural";
import { storedLabel } from "@/lib/stored-labels";

export type AttentionItem = { id: string; href: string; title: string; detail: string; icon: ReactNode };

/** The home page's "needs your attention" list as a bell: a count badge on the button, the rows in a popover. */
export function AttentionBell({ items, loading = false, side }: { items: AttentionItem[]; /** Still being worked out: an empty list says nothing yet. */ loading?: boolean; side?: "top" | "right" | "bottom" | "left" }) {
  const count = items.length;
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative" aria-label={count > 0 ? `${plural(count, "item")} need attention` : loading ? "Needs attention" : "Nothing needs attention"}>
          <BellIcon className="size-5" aria-hidden="true" />
          {count > 0 ? (
            <span aria-hidden="true" className="absolute -top-1 -right-1 flex min-w-5 items-center justify-center rounded-full bg-action-primary-default px-1 text-caption font-semibold tabular-nums text-action-primary-foreground">{count}</span>
          ) : null}
        </Button>
      </PopoverTrigger>
      <PopoverContent side={side} align="end" className="w-80 p-2">
        <h2 className="px-2 py-1.5 text-heading-sm">Needs attention</h2>
        {count > 0 ? (
          <ul className="divide-y">
            {items.map(item => (
              <li key={item.id} className="py-1 first:pt-0 last:pb-0">
                <Link href={item.href} className="flex min-h-14 items-center gap-3 rounded-container-sm px-2 py-3 transition-colors hover:bg-interactive-hover">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-container-sm bg-background-subtle text-text-primary">{item.icon}</span>
                  <span className="min-w-0 flex-1"><span className="block text-sm font-medium">{item.title}</span><span className="block text-xs text-text-secondary">{item.detail}</span></span>
                  <ChevronRightIcon className="size-4 shrink-0 text-text-secondary" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        ) : loading ? (
          <ListLoadingRows rows={2} />
        ) : (
          <EmptyState size="sm" variant="cleared" title="Nothing needs attention right now" />
        )}
      </PopoverContent>
    </Popover>
  );
}

const UNCATEGORIZED = "อื่น ๆ";

/** The bell for the global navbar: computes the attention items itself, so it works on every page. */
export function GlobalAttentionBell({ side }: { side?: "top" | "right" | "bottom" | "left" }) {
  const { data, status } = useDashboardSource();
  const suggestionState = useTransferSuggestions();
  const transferGuess = suggestionState.status === "ready" ? transferSuggestionCount(suggestionState.suggestions) : 0;
  const tabs = homeTabAccounts(data?.accounts ?? [], sortAccounts);
  const unassigned = tabs.length && data ? unassignedThisMonth(data.expenses, data.incomes, data.monthStart) : 0;
  const pendingCount = data?.pendingExpenses.length ?? 0;
  // Rows still in the default "Other" category this month (statement imports land there): the review queue.
  const uncategorizedCount = (data?.expenses ?? []).filter(row => row.status !== "cancelled" && !isInternalTransfer(row) && row.expenseDate.slice(0, 7) === data?.monthStart.slice(0, 7) && expenseCategory(row) === UNCATEGORIZED).length;
  const attentionItems: AttentionItem[] = [];
  if (status !== "error") {
    if (pendingCount > 0) attentionItems.push({ id: "pending", href: "/expenses?status=pending", title: `${plural(pendingCount, "entry", "entries")} pending review`, detail: "Check the category and amount, then confirm each one", icon: <ClockIcon className="size-4" aria-hidden="true" /> });
    if (transferGuess > 0) attentionItems.push({ id: "transfers", href: "/accounts/transfers-review", title: `${plural(transferGuess, "entry", "entries")} may be transfers between accounts`, detail: "Review and match them so they do not count as income or spending", icon: <CardsIcon className="size-4" aria-hidden="true" /> });
    if (unassigned > 0 && data) attentionItems.push({ id: "unassigned", href: `/expenses?account=none&month=${data.monthStart}`, title: `${plural(unassigned, "entry", "entries")} this month without an account`, detail: "You can tag several at once on the transactions page", icon: <CardsIcon className="size-4" aria-hidden="true" /> });
    if (uncategorizedCount > 0 && data) attentionItems.push({ id: "uncategorized", href: `/expenses?category=${encodeURIComponent(UNCATEGORIZED)}&month=${data.monthStart}`, title: `${plural(uncategorizedCount, "entry", "entries")} this month in “${storedLabel(UNCATEGORIZED)}”`, detail: "Statement entries land here. You can categorize several at once on the transactions page", icon: <TagsIcon className="size-4" aria-hidden="true" /> });
  }
  return <AttentionBell items={attentionItems} loading={status === "loading" || suggestionState.status === "loading"} side={side} />;
}
