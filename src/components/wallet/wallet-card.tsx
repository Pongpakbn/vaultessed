"use client";

import type { CSSProperties } from "react";

import { cardSetupHint } from "@/lib/card-statement";
import { RollingCounter } from "@/components/shared/rolling-counter";
import { formatCurrency, formatDate } from "@/lib/format";
import { ALL_ACCOUNTS_DESIGN, cardColor, presetDesign, toneSlot, type WalletCardDesign } from "@/lib/wallet-card-design";
import { CARD_TYPE_LABEL, type CardAccentSlot, type CardVariant, type WalletCardSummary } from "@/lib/wallet";
import { cn } from "@/lib/utils";
import type { FinancialAccount } from "@/types/finance";
import styles from "./wallet-card.module.css";
import { WalletCardPattern } from "./wallet-card-pattern";
import { plural } from "@/lib/plural";

// Card faces mix the app's own accent tokens into the dark surface; no bank logos or bank colours.
const money = (value: number) => `${value < 0 ? "−" : ""}${formatCurrency(Math.abs(value))}`;

const SLOT_CLASS: Record<CardAccentSlot, string> = { 1: "wallet-card-slot-1", 2: "wallet-card-slot-2", 3: "wallet-card-slot-3", 4: "wallet-card-slot-4", 5: "wallet-card-slot-5", 6: "wallet-card-slot-6" };

// A card is dark whatever the app theme, so its face is scoped to the dark tokens. A card's own image replaces the
// pattern on the front, under a shade that keeps the labels readable on any picture.
const Face = ({ design, image, variant, className, style, children }: { design: WalletCardDesign; image?: string | null; variant?: CardVariant; className?: string; style?: CSSProperties; children: React.ReactNode }) => {
  const slot = toneSlot(design.tone);
  const custom = cardColor(design);
  return <div data-brand="default" data-theme="dark" data-card-image={image ? "" : undefined} data-card-pattern={design.pattern} data-card-tone={design.tone} data-card-variant={variant}
    style={custom ? { ...style, "--wallet-accent": custom } as CSSProperties : style}
    className={cn("relative flex aspect-[1.586/1] w-full flex-col overflow-hidden rounded-container-md text-left text-text-primary", styles.face, slot ? SLOT_CLASS[slot] : undefined, className)}>
    <span aria-hidden="true" className={styles.decoration}>
      {image ? <><span className={styles.image} style={{ backgroundImage: `url("${image}")` }} /><span className={styles.imageShade} /></>
        : <WalletCardPattern pattern={design.pattern} className={styles.pattern} />}
    </span>
    <div className={cn("relative flex min-h-0 flex-1 flex-col justify-between", styles.content)}>{children}</div>
  </div>;
};

/** One account drawn as a card. Presentational: the stack decides how it moves and what a click does. */
export function WalletCard({ account, summary, design = presetDesign(0), image, className, style }: { account: FinancialAccount; summary: WalletCardSummary; design?: WalletCardDesign; /** The card's own picture (a data URL), drawn in place of the pattern. */ image?: string | null; className?: string; style?: CSSProperties }) {
  const statement = summary.statement?.status === "ready" ? summary.statement : null;
  const credit = summary.variant === "credit";
  const amount = credit ? (summary.owed === null ? null : formatCurrency(summary.owed)) : summary.balance === null ? null : money(summary.balance);
  const amountValue = credit ? summary.owed : summary.balance;
  const contactless = summary.variant === "credit" || summary.variant === "debit";
  if (contactless) return <Face design={design} image={image} variant={summary.variant} className={className} style={style}>
    <div className="flex min-w-0 items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-2.5">
        <span className="truncate text-label-sm font-semibold" title={account.institution || "vaultessed"}>{account.institution || "vaultessed"}</span>
      </div>
    </div>
    <div className={styles.identity}>
      {account.numberLast4 ? <span className="flex min-w-0 items-center gap-3 font-mono text-body-md tabular-nums" aria-label={`Card ending ${account.numberLast4}`}>
        <span aria-hidden="true" className={styles.numberMask}>{Array.from({ length: 4 }, (_, i) => <span key={i} />)}</span>
        <span className="tracking-widest">{account.numberLast4}</span>
      </span> : null}
    </div>
    <div className={styles.footer}>
      <div className="min-w-0">
        <span className="mb-1 flex items-center gap-2 text-caption wallet-text-muted">{credit ? "Credit card" : "Debit card"}{account.isDefault ? <span className={styles.defaultBadge}>Default</span> : null}</span>
        <span className="block truncate text-label-sm font-semibold" title={account.name}>{account.name}</span>
      </div>
      <div className={cn("min-w-0 text-right tabular-nums", styles.balance)}>
        <span className="mb-1 block text-caption wallet-text-muted">{credit ? "Balance owed" : "Current balance"}</span>
        <span className="block truncate text-heading-md font-semibold tracking-tight" title={amount ?? undefined}>{amountValue === null ? "No balance yet" : <RollingCounter value={amountValue} />}</span>
      </div>
    </div>
    {credit && statement && statement.outstanding > 0 ? <span className={cn("block truncate text-caption wallet-text-muted", styles.statement)} title={`Billing cycle ${formatCurrency(statement.outstanding)} · due ${formatDate(statement.dueDate)}`}>Billing cycle {formatCurrency(statement.outstanding)} · due {formatDate(statement.dueDate)}</span> : null}
  </Face>;
  return <Face design={design} image={image} variant={summary.variant} className={className} style={style}>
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
        {account.isDefault ? <span className="shrink-0 rounded-full border border-current/30 px-1.5 text-xs">Default</span> : null}
      </span>
      <span className="min-w-0 shrink-0 text-right">
        {amount === null ? <span className="block text-caption wallet-text-muted">No opening balance set</span> : <>
          <span className="block text-caption wallet-text-muted">{credit ? "Owed" : "Current balance"}</span>
          <span className="block truncate text-heading-md font-semibold leading-tight"><RollingCounter value={amountValue!} /></span></>}
        {credit && statement && statement.outstanding > 0 ? <span className="block text-caption wallet-text-muted">Paid this cycle {formatCurrency(statement.outstanding)} · by {formatDate(statement.dueDate)}</span> : null}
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
  return <Face design={design} className={className}>
    <span aria-hidden="true" className={styles.magstripe} />
    <span className={styles.backFigures}>
      {summary.variant !== "credit" ? <>
        <Row label="Income this month" value={formatCurrency(month.monthlyIncome)} strong />
        <Row label="Expenses this month" value={formatCurrency(month.monthlyExpense)} strong />
      </> : statement?.status === "ready" ? <>
        <Row label="Due this cycle" value={formatCurrency(statement.outstanding)} strong />
        <Row label="Statement day" value={formatDate(statement.statementDate)} />
        <Row label="Due" value={formatDate(statement.dueDate)} />
      </> : <span className="text-caption">{statement ? cardSetupHint(statement.missing) : null}</span>}
      {billCount !== undefined || planCount !== undefined ? <Row label="Bills and installments" value={`${plural(billCount ?? 0, "bill")} · ${plural(planCount ?? 0, "installment")}`} /> : null}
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
        <span className="block truncate text-caption font-semibold uppercase tracking-wide">All accounts</span>
        <span className="block truncate text-caption wallet-text-muted">Total of {plural(count, "account")}</span>
      </span>
    </span>
    <span className="flex items-end justify-between gap-3 tabular-nums">
      <span className="shrink-0 text-caption wallet-text-muted">{plural(count, "account")}</span>
      {total === null ? <span className="min-w-0 text-right text-sm wallet-text-muted">Set every opening balance to see the total</span> : <span className="min-w-0 text-right"><span className="block text-caption wallet-text-muted">Total</span><span className="block truncate text-heading-md font-semibold leading-tight sm:text-heading-lg">{money(total)}</span></span>}
    </span>
  </Face>;
}
