"use client";

import { BellIcon, CardsIcon, ChevronRightIcon, ClockIcon, TagsIcon } from "@pongpakbn/icons";
import { Popover, PopoverContent, PopoverTrigger } from "@pongpakbn/ui";
import { LockedLink as Link } from "@/components/layout/navigation-lock";
import type { ReactNode } from "react";

import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import { useDashboardSource } from "@/hooks/use-dashboard-source";
import { useTransferSuggestions } from "@/hooks/use-transfer-suggestions";
import { unassignedThisMonth, homeTabAccounts } from "@/lib/home-account-view";
import { sortAccounts } from "@/lib/account-kinds";
import { expenseCategory, isInternalTransfer } from "@/lib/transaction-analysis";
import { transferSuggestionCount } from "@/lib/transfer-matching";

export type AttentionItem = { id: string; href: string; title: string; detail: string; icon: ReactNode };

/** The home page's "needs your attention" list as a bell: a count badge on the button, the rows in a popover. */
export function AttentionBell({ items, side }: { items: AttentionItem[]; side?: "top" | "right" | "bottom" | "left" }) {
  const count = items.length;
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative" aria-label={count > 0 ? `ต้องจัดการ ${count} เรื่อง` : "ต้องจัดการ ไม่มีเรื่องค้าง"}>
          <BellIcon className="size-5" aria-hidden="true" />
          {count > 0 ? (
            <span aria-hidden="true" className="absolute -top-1 -right-1 flex min-w-5 items-center justify-center rounded-full bg-action-primary-default px-1 text-caption font-semibold tabular-nums text-action-primary-foreground">{count}</span>
          ) : null}
        </Button>
      </PopoverTrigger>
      <PopoverContent side={side} align="end" className="w-80 p-2">
        <h2 className="px-2 py-1.5 text-heading-sm">ต้องจัดการ</h2>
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
        ) : (
          <EmptyState size="sm" variant="cleared" title="ไม่มีเรื่องที่ต้องจัดการตอนนี้" />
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
  // Rows still in the default "อื่น ๆ" category this month (statement imports land there): the review queue.
  const uncategorizedCount = (data?.expenses ?? []).filter(row => row.status !== "cancelled" && !isInternalTransfer(row) && row.expenseDate.slice(0, 7) === data?.monthStart.slice(0, 7) && expenseCategory(row) === UNCATEGORIZED).length;
  const attentionItems: AttentionItem[] = [];
  if (status !== "error") {
    if (pendingCount > 0) attentionItems.push({ id: "pending", href: "/expenses?status=pending", title: `มี ${pendingCount} รายการรอตรวจสอบ`, detail: "ตรวจหมวดและยอด แล้วยืนยันทีละรายการ", icon: <ClockIcon className="size-4" aria-hidden="true" /> });
    if (transferGuess > 0) attentionItems.push({ id: "transfers", href: "/accounts/transfers-review", title: `มี ${transferGuess} รายการน่าจะเป็นเงินโอนระหว่างบัญชี`, detail: "ตรวจและจับคู่ เพื่อไม่ให้นับเป็นรายรับหรือรายจ่าย", icon: <CardsIcon className="size-4" aria-hidden="true" /> });
    if (unassigned > 0 && data) attentionItems.push({ id: "unassigned", href: `/expenses?account=none&month=${data.monthStart}`, title: `เดือนนี้มี ${unassigned} รายการยังไม่ระบุบัญชี`, detail: "ระบุบัญชีทีละหลายรายการได้ในหน้ารายการ", icon: <CardsIcon className="size-4" aria-hidden="true" /> });
    if (uncategorizedCount > 0 && data) attentionItems.push({ id: "uncategorized", href: `/expenses?category=${encodeURIComponent(UNCATEGORIZED)}&month=${data.monthStart}`, title: `เดือนนี้มี ${uncategorizedCount} รายการอยู่ในหมวด "${UNCATEGORIZED.replace(/ /g, "\u00A0")}"`, detail: "รายการจาก Statement ลงหมวดนี้ จัดหมวดทีละหลายรายการได้ในหน้ารายการ", icon: <TagsIcon className="size-4" aria-hidden="true" /> });
  }
  return <AttentionBell items={attentionItems} side={side} />;
}
