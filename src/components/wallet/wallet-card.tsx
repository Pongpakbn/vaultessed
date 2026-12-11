"use client";

import { CardsIcon, HandIcon, PhoneIcon } from "@pongpakbn/icons";
import type { CSSProperties } from "react";

import { formatCurrency, formatDate } from "@/lib/format";
import type { CardStyle } from "@/lib/wallet-card-style";
import { CARD_TYPE_LABEL, cardAccentSlot, type CardAccentSlot, type CardVariant, type WalletCardSummary } from "@/lib/wallet";
import { cn } from "@/lib/utils";
import type { FinancialAccount } from "@/types/finance";

// Card faces use only the app's own colours; no bank logos or bank colours.
const DARK = "border-transparent bg-surface-inverse text-text-inverse";
const LIGHT = "border-border-default bg-surface-card text-text-primary";
const TINTED = "wallet-card-tinted bg-surface-card text-text-primary";
const FACE: Record<CardStyle, Record<CardVariant, string>> = {
  color: { credit: DARK, debit: TINTED, cash: LIGHT, ewallet: LIGHT, other: LIGHT },
  light: { credit: LIGHT, debit: LIGHT, cash: LIGHT, ewallet: LIGHT, other: LIGHT },
  dark: { credit: DARK, debit: DARK, cash: DARK, ewallet: DARK, other: DARK },
};
const ALL_FACE: Record<CardStyle, string> = { color: "border-border-subtle bg-background-subtle text-text-primary", light: LIGHT, dark: DARK };

const money = (value: number) => `${value < 0 ? "−" : ""}${formatCurrency(Math.abs(value))}`;

/** Realistic minimal EMV chip. */
const EmvChip = () => <svg aria-hidden="true" viewBox="0 0 40 28" className="h-7 w-10 shrink-0">
  <rect x="0.75" y="0.75" width="38.5" height="26.5" rx="5" fill="currentColor" fillOpacity="0.14" stroke="currentColor" strokeOpacity="0.6" strokeWidth="1.5" />
  <path d="M0.75 10h11M0.75 18h11M28.25 10h11M28.25 18h11M12 10v8M28 10v8M12 14h16M20 1v6M20 21v6" fill="none" stroke="currentColor" strokeOpacity="0.55" strokeWidth="1.2" />
  <rect x="12" y="7" width="16" height="14" rx="3" fill="none" stroke="currentColor" strokeOpacity="0.6" strokeWidth="1.2" />
</svg>;

const KindBadge = ({ variant }: { variant: CardVariant }) => {
  const Icon = variant === "cash" ? HandIcon : variant === "ewallet" ? PhoneIcon : CardsIcon;
  return <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-full border border-current/30 bg-current/10"><Icon className="size-5" aria-hidden="true" /></span>;
};

/** Contactless symbol: four quiet arcs. */
const ContactlessIcon = () => <svg aria-hidden="true" viewBox="0 0 24 24" className="size-6 shrink-0 wallet-text-muted" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
  <path d="M7 8.5a5 5 0 0 1 0 7" /><path d="M10.5 6a9 9 0 0 1 0 12" /><path d="M14 3.5a13 13 0 0 1 0 17" /></svg>;

const SLOT_CLASS: Record<CardAccentSlot, string> = { 1: "wallet-card-slot-1", 2: "wallet-card-slot-2", 3: "wallet-card-slot-3", 4: "wallet-card-slot-4", 5: "wallet-card-slot-5", 6: "wallet-card-slot-6" };

const Face = ({ face, slot, className, style, children }: { face: string; slot: CardAccentSlot; className?: string; style?: CSSProperties; children: React.ReactNode }) =>
  <div data-hero-card={face.includes("surface-inverse") ? "" : undefined} style={style}
    className={cn("relative flex aspect-[1.586/1] w-full flex-col overflow-hidden rounded-container-md border text-left shadow-md", SLOT_CLASS[slot], face, className)}>
    <span aria-hidden="true" className="wallet-accent-glow pointer-events-none absolute inset-0" />
    <span aria-hidden="true" className="wallet-sheen pointer-events-none absolute inset-0" />
    <div className="relative flex min-h-0 flex-1 flex-col justify-between p-5 sm:p-6">{children}</div>
  </div>;

/** One account drawn as a card. Presentational: the stack decides how it moves and what a click does. */
export function WalletCard({ account, summary, cardStyle, accentSlot, className, style }: { account: FinancialAccount; summary: WalletCardSummary; cardStyle: CardStyle; accentSlot?: CardAccentSlot; className?: string; style?: CSSProperties }) {
  const statement = summary.statement?.status === "ready" ? summary.statement : null;
  const credit = summary.variant === "credit";
  const amount = credit ? (summary.owed === null ? null : formatCurrency(summary.owed)) : summary.balance === null ? null : money(summary.balance);
  const slot = accentSlot ?? cardAccentSlot(account.id);
  const contactless = summary.variant === "credit" || summary.variant === "debit";
  return <Face face={FACE[cardStyle][summary.variant]} slot={slot} className={className} style={style}>
    <span className="flex items-start justify-between gap-3">
      <span className="min-w-0">
        <span className="block truncate text-caption font-semibold uppercase tracking-wide">{account.institution || CARD_TYPE_LABEL[summary.variant]}</span>
        {account.institution ? <span className="block truncate text-caption wallet-text-muted">{CARD_TYPE_LABEL[summary.variant]}</span> : null}
      </span>
      {contactless ? <span className="flex shrink-0 items-center gap-2"><EmvChip /><ContactlessIcon /></span> : <KindBadge variant={summary.variant} />}
    </span>
    {account.numberLast4 ? <span className="block font-mono text-sm tracking-widest wallet-text-soft tabular-nums sm:text-base">•••• •••• •••• {account.numberLast4}</span> : <span />}
    <span className="flex items-end justify-between gap-3 tabular-nums">
      <span className="flex min-w-0 items-center gap-2">
        <span className="truncate text-sm font-semibold">{account.name}</span>
        {account.isDefault ? <span className="shrink-0 rounded-full border border-current/30 px-1.5 text-xs">หลัก</span> : null}
      </span>
      <span className="min-w-0 shrink-0 text-right">
        {amount === null ? <span className="block text-caption wallet-text-muted">ยังไม่ตั้งยอดตั้งต้น</span> : <>
          <span className="block text-caption wallet-text-muted">{credit ? "ยอดค้าง" : "ยอดคงเหลือ"}</span>
          <span className="block truncate text-heading-md font-semibold leading-tight">{amount}</span></>}
        {credit && statement && statement.outstanding > 0 ? <span className="block text-caption wallet-text-muted">จ่ายรอบนี้ {formatCurrency(statement.outstanding)} · ภายใน {formatDate(statement.dueDate)}</span> : null}
      </span>
    </span>
  </Face>;
}

/** The "all accounts" card: no number, just the total when every account has a balance. */
export function AllAccountsCard({ total, count, cardStyle, className, style }: { total: number | null; count: number; cardStyle: CardStyle; className?: string; style?: CSSProperties }) {
  return <Face face={ALL_FACE[cardStyle]} slot={6} className={className} style={style}>
    <span className="flex items-start justify-between gap-3">
      <span className="min-w-0">
        <span className="block truncate text-caption font-semibold uppercase tracking-wide">ทุกบัญชี</span>
        <span className="block truncate text-caption wallet-text-muted">รวม {count} บัญชี</span>
      </span>
      <KindBadge variant="other" />
    </span>
    <span />
    <span className="flex items-end justify-between gap-3 tabular-nums">
      {total === null ? <span className="text-sm wallet-text-muted">ตั้งยอดตั้งต้นให้ครบเพื่อดูยอดรวม</span> : <span className="min-w-0"><span className="block text-caption wallet-text-muted">ยอดรวม</span><span className="block truncate text-heading-md font-semibold leading-tight sm:text-heading-lg">{money(total)}</span></span>}
      <span className="shrink-0 text-right text-caption wallet-text-muted">{count} บัญชี</span>
    </span>
  </Face>;
}
