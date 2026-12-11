"use client";

import Link from "next/link";
import { CardsIcon } from "@pongpakbn/icons";

import { SegmentedControl } from "@/components/shared/segmented-control";
import { ALL_ACCOUNTS } from "@/lib/home-account-view";
import type { FinancialAccount } from "@/types/finance";

/** The home page's account switcher: all accounts, then each visible account. Rendered only with two or more. */
export function AccountTabs({ accounts, value, onChange }: { accounts: FinancialAccount[]; value: string; onChange: (id: string) => void }) {
  if (!accounts.length) return null;
  return <div className="flex flex-wrap items-center gap-3">
    <SegmentedControl label="เลือกบัญชีที่แสดง" scrollable value={value} onChange={onChange}
      options={[[ALL_ACCOUNTS, "ทุกบัญชี", { icon: <CardsIcon className="size-4" aria-hidden="true" /> }] as const, ...accounts.map(a => [a.id, a.name] as const)]} />
    {value !== ALL_ACCOUNTS ? <Link href="/accounts" className="text-sm text-text-brand hover:underline">จัดการบัญชี</Link> : null}
  </div>;
}
