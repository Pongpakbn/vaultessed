"use client";

import Link from "next/link";
import { useState } from "react";

import { SettingsSection } from "@/components/settings/settings-section";
import { buttonVariants } from "@/components/ui/button";
import { TiltCard } from "@/components/wallet/tilt-card";
import { AllAccountsCard, WalletCard, WalletCardBack } from "@/components/wallet/wallet-card";
import { CardAppearanceControls } from "@/components/settings/card-appearance-controls";
import { useDashboardSource } from "@/hooks/use-dashboard-source";
import { accountsTotal } from "@/lib/account-activity";
import { sortAccounts } from "@/lib/account-kinds";
import { toBangkokISODate } from "@/lib/finance-calc";
import { accountMonthView, ALL_ACCOUNTS } from "@/lib/home-account-view";
import { useSelectedAccount } from "@/lib/selected-account";
import { cn } from "@/lib/utils";
import { cardVariant, walletCardSummary } from "@/lib/wallet";
import { ALL_ACCOUNTS_DESIGN, cardDesign, presetDesign, useWalletCardDesigns } from "@/lib/wallet-card-design";

export function AppearanceSettingsContent() {
  const { data, status } = useDashboardSource();
  const accounts = sortAccounts((data?.accounts ?? []).filter(a => !a.archivedAt));
  const { selected } = useSelectedAccount(accounts);
  const [picked, setPicked] = useState<string | null>(null);
  const [designs, setDesign] = useWalletCardDesigns();

  if (!data) return <p className="text-body-sm text-text-secondary" role="status">{status === "error" ? "โหลดรายการบัตรไม่สำเร็จ ลองเปิดหน้านี้ใหม่" : "กำลังโหลดบัตร..."}</p>;

  const account = accounts.find(a => a.id === (picked ?? selected));
  const cardId = account?.id ?? ALL_ACCOUNTS;
  const design = cardDesign(designs, cardId, account ? presetDesign((data.accounts ?? []).findIndex(a => a.id === account.id)) : ALL_ACCOUNTS_DESIGN);
  const expenses = data.expenses, incomes = data.incomes, transfers = data.transfers ?? [];
  const today = toBangkokISODate(new Date());
  const total = accountsTotal(data.accounts ?? [], expenses, incomes, transfers, today);

  return <>
    <SettingsSection title="ตัวอย่างบัตร" description="เลือกใบที่จะปรับแต่ง แต่ละใบมีดีไซน์ของตัวเอง">
      <div role="group" aria-label="บัตรที่จะปรับแต่ง" className="flex flex-wrap gap-2">
        {[{ id: ALL_ACCOUNTS, name: "ทุกบัญชี" }, ...accounts].map(option => <button key={option.id} type="button" aria-pressed={option.id === cardId} onClick={() => setPicked(option.id)}
          className={cn("min-h-8 rounded-full border px-3 py-1 text-caption font-medium wds-focus-ring", option.id === cardId ? "border-border-strong bg-background-subtle text-text-primary" : "border-border-subtle text-text-secondary hover:border-border-strong")}>{option.name}</button>)}
      </div>
      <div className="mx-auto w-full max-w-md" aria-label="ตัวอย่างรูปแบบบัตร">
        <TiltCard key={cardId}
          front={account
            ? <WalletCard account={account} summary={walletCardSummary(account, expenses, incomes, transfers, today)} design={design} />
            : <AllAccountsCard total={total.status === "ready" ? total.total : null} count={accounts.length} design={design} />}
          back={account && ["credit", "debit"].includes(cardVariant(account.kind)) ? <WalletCardBack account={account} summary={walletCardSummary(account, expenses, incomes, transfers, today)} month={accountMonthView(expenses, incomes, transfers, account.id, data.monthStart)} design={design} className="aspect-auto h-full" /> : undefined} />
      </div>
    </SettingsSection>
    <SettingsSection title="ปรับแต่งบัตร" description="เปลี่ยนเฉพาะใบที่เลือก บันทึกอัตโนมัติบนเบราว์เซอร์นี้">
      <CardAppearanceControls design={design} onDesign={patch => setDesign(cardId, patch)} />
      <Link href="/wallet" className={buttonVariants({ variant: "outline" })}>ดูในกระเป๋าบัตร</Link>
    </SettingsSection>
  </>;
}
