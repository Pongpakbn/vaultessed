"use client";

import type { CSSProperties } from "react";

import { cardSetupHint } from "@/lib/card-statement";
import { RollingCounter } from "@/components/shared/rolling-counter";
import { formatCurrency, formatDate } from "@/lib/format";
import { ALL_ACCOUNTS_DESIGN, characterImage, presetDesign, toneSlot, type WalletCardDesign } from "@/lib/wallet-card-design";
import { CARD_TYPE_LABEL, type CardAccentSlot, type CardVariant, type WalletCardSummary } from "@/lib/wallet";
import { cn } from "@/lib/utils";
import type { FinancialAccount } from "@/types/finance";
import styles from "./wallet-card.module.css";
import { WalletCardPattern } from "./wallet-card-pattern";

// Card faces mix the app's own accent tokens into the dark surface; no bank logos or bank colours.
const money = (value: number) => `${value < 0 ? "−" : ""}${formatCurrency(Math.abs(value))}`;

const SLOT_CLASS: Record<CardAccentSlot, string> = { 1: "wallet-card-slot-1", 2: "wallet-card-slot-2", 3: "wallet-card-slot-3", 4: "wallet-card-slot-4", 5: "wallet-card-slot-5", 6: "wallet-card-slot-6" };

// A card is dark whatever the app theme, so its face is scoped to the dark tokens.
const Face = ({ design, variant, className, style, children }: { design: WalletCardDesign; variant?: CardVariant; className?: string; style?: CSSProperties; children: React.ReactNode }) => {
  const image = characterImage(design.character);
  return <div data-brand="default" data-theme="dark" data-card-character={design.character} data-card-pattern={design.pattern} data-card-tone={design.tone} data-card-variant={variant} style={style}
    className={cn("relative flex aspect-[1.586/1] w-full flex-col overflow-hidden rounded-container-md text-left text-text-primary", styles.face, SLOT_CLASS[toneSlot(design.tone)], className)}>
    <span aria-hidden="true" className={styles.decoration}>
      <WalletCardPattern pattern={design.pattern} className={styles.pattern} />
      {image ? <span className={styles.character} style={{ backgroundImage: `url(${image})` }} /> : null}
    </span>
    <div className={cn("relative flex min-h-0 flex-1 flex-col justify-between", styles.content)}>{children}</div>
  </div>;
};

/** One account drawn as a card. Presentational: the stack decides how it moves and what a click does. */
export function WalletCard({ account, summary, design = presetDesign(0), className, style }: { account: FinancialAccount; summary: WalletCardSummary; design?: WalletCardDesign; className?: string; style?: CSSProperties }) {
  const statement = summary.statement?.status === "ready" ? summary.statement : null;
  const credit = summary.variant === "credit";
  const amount = credit ? (summary.owed === null ? null : formatCurrency(summary.owed)) : summary.balance === null ? null : money(summary.balance);
  const amountValue = credit ? summary.owed : summary.balance;
  const contactless = summary.variant === "credit" || summary.variant === "debit";
  if (contactless) return <Face design={design} variant={summary.variant} className={className} style={style}>
    <div className="flex min-w-0 items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-2.5">
        <span className="truncate text-label-sm font-semibold" title={account.institution || "vaultessed"}>{account.institution || "vaultessed"}</span>
      </div>
    </div>
    <div className={styles.identity}>
      {account.numberLast4 ? <span className="flex min-w-0 items-center gap-3 font-mono text-body-md tabular-nums" aria-label={`เลขท้ายบัตร ${account.numberLast4}`}>
        <span aria-hidden="true" className={styles.numberMask}>{Array.from({ length: 4 }, (_, i) => <span key={i} />)}</span>
        <span className="tracking-widest">{account.numberLast4}</span>
      </span> : null}
    </div>
    <div className={styles.footer}>
      <div className="min-w-0">
        <span className="mb-1 flex items-center gap-2 text-caption wallet-text-muted">{credit ? "บัตรเครดิต" : "บัตรเดบิต"}{account.isDefault ? <span className={styles.defaultBadge}>หลัก</span> : null}</span>
        <span className="block truncate text-label-sm font-semibold" title={account.name}>{account.name}</span>
      </div>
      <div className={cn("min-w-0 text-right tabular-nums", styles.balance)}>
        <span className="mb-1 block text-caption wallet-text-muted">{credit ? "ยอดค้างชำระ" : "ยอดคงเหลือ"}</span>
        <span className="block truncate text-heading-md font-semibold tracking-tight" title={amount ?? undefined}>{amountValue === null ? "ยังไม่ระบุยอด" : <RollingCounter value={amountValue} />}</span>
      </div>
    </div>
    {credit && statement && statement.outstanding > 0 ? <span className={cn("block truncate text-caption wallet-text-muted", styles.statement)} title={`รอบบิล ${formatCurrency(statement.outstanding)} · ครบกำหนด ${formatDate(statement.dueDate)}`}>รอบบิล {formatCurrency(statement.outstanding)} · ครบกำหนด {formatDate(statement.dueDate)}</span> : null}
  </Face>;
  return <Face design={design} variant={summary.variant} className={className} style={style}>
    <span className="flex items-start justify-between gap-3">
      <span className="min-w-0">
        <span className="block truncate text-caption font-semibold uppercase tracking-wide">{account.institution || CARD_TYPE_LABEL[summary.variant]}</span>
        {account.institution ? <span className="block truncate text-caption wallet-text-muted">{CARD_TYPE_LABEL[summary.variant]}</span> : null}
      </span>
    </span>
    {account.numberLast4 ? <span className="block font-mono text-body-sm tracking-widest wallet-text-soft tabular-nums">•••• {account.numberLast4}</span> : null}
    <span className="flex items-end justify-between gap-3 tabular-nums">
      <span className="flex min-w-0 items-center gap-2">
        <span className="truncate text-sm font-semibold">{account.name}</span>
        {account.isDefault ? <span className="shrink-0 rounded-full border border-current/30 px-1.5 text-xs">หลัก</span> : null}
      </span>
      <span className="min-w-0 shrink-0 text-right">
        {amount === null ? <span className="block text-caption wallet-text-muted">ยังไม่ตั้งยอดตั้งต้น</span> : <>
          <span className="block text-caption wallet-text-muted">{credit ? "ยอดค้าง" : "ยอดคงเหลือ"}</span>
          <span className="block truncate text-heading-md font-semibold leading-tight"><RollingCounter value={amountValue!} /></span></>}
        {credit && statement && statement.outstanding > 0 ? <span className="block text-caption wallet-text-muted">จ่ายรอบนี้ {formatCurrency(statement.outstanding)} · ภายใน {formatDate(statement.dueDate)}</span> : null}
      </span>
    </span>
  </Face>;
}

const Row = ({ label, value, strong }: { label: string; value: string; strong?: boolean }) =>
  <span className="flex items-baseline justify-between gap-3">
    <span className="truncate text-caption wallet-text-muted">{label}</span>
    <span className={cn("shrink-0 tabular-nums font-semibold", strong ? "text-heading-sm" : "text-label-sm")}>{value}</span>
  </span>;

/** The other side of a debit or credit card: what does not fit on the front. No full number, no security code. */
export function WalletCardBack({ account, summary, month, design = presetDesign(0), className, billCount, planCount }: { account: FinancialAccount; summary: WalletCardSummary; month: { monthlyIncome: number; monthlyExpense: number }; design?: WalletCardDesign; className?: string; /** Bills tied to this card, and installment plans paid with it; the line is left out when neither is known. */ billCount?: number; planCount?: number }) {
  const statement = summary.statement;
  return <Face design={{ ...design, character: "none" }} className={className}>
    <span aria-hidden="true" className={styles.magstripe} />
    <span className={styles.backFigures}>
      {summary.variant !== "credit" ? <>
        <Row label="รายรับเดือนนี้" value={formatCurrency(month.monthlyIncome)} strong />
        <Row label="รายจ่ายเดือนนี้" value={formatCurrency(month.monthlyExpense)} strong />
      </> : statement?.status === "ready" ? <>
        <Row label="ต้องจ่ายรอบนี้" value={formatCurrency(statement.outstanding)} strong />
        <Row label="วันตัดรอบ" value={formatDate(statement.statementDate)} />
        <Row label="ครบกำหนด" value={formatDate(statement.dueDate)} />
      </> : <span className="text-caption">{statement ? cardSetupHint(statement.missing) : null}</span>}
      {billCount !== undefined || planCount !== undefined ? <Row label="บิลและงวดผ่อน" value={`${billCount ?? 0} บิล · ${planCount ?? 0} งวดผ่อน`} /> : null}
    </span>
    <span className={cn("flex items-end justify-between gap-3 text-caption wallet-text-muted", styles.backName)}>
      <span className="truncate">{account.name}</span>
      {account.numberLast4 ? <span className="shrink-0 font-mono tracking-widest tabular-nums">•••• {account.numberLast4}</span> : null}
    </span>
  </Face>;
}

/** The "all accounts" card: no number, just the total when every account has a balance. */
export function AllAccountsCard({ total, count, design = ALL_ACCOUNTS_DESIGN, className, style }: { total: number | null; count: number; design?: WalletCardDesign; className?: string; style?: CSSProperties }) {
  return <Face design={design} className={className} style={style}>
    <span className="flex items-start justify-between gap-3">
      <span className="min-w-0">
        <span className="block truncate text-caption font-semibold uppercase tracking-wide">ทุกบัญชี</span>
        <span className="block truncate text-caption wallet-text-muted">รวม {count} บัญชี</span>
      </span>
    </span>
    <span className="flex items-end justify-between gap-3 tabular-nums">
      <span className="shrink-0 text-caption wallet-text-muted">{count} บัญชี</span>
      {total === null ? <span className="min-w-0 text-right text-sm wallet-text-muted">ตั้งยอดตั้งต้นให้ครบเพื่อดูยอดรวม</span> : <span className="min-w-0 text-right"><span className="block text-caption wallet-text-muted">ยอดรวม</span><span className="block truncate text-heading-md font-semibold leading-tight sm:text-heading-lg">{money(total)}</span></span>}
    </span>
  </Face>;
}
