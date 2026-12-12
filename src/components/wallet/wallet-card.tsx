"use client";

import { CardsIcon, HandIcon, PhoneIcon } from "@pongpakbn/icons";
import type { CSSProperties } from "react";

import { formatCurrency, formatDate } from "@/lib/format";
import type { CardStyle } from "@/lib/wallet-card-style";
import { DEFAULT_CARD_DESIGN, designAccentSlot, type CardArtwork, type WalletCardDesign } from "@/lib/wallet-card-design";
import { CARD_TYPE_LABEL, cardAccentSlot, type CardAccentSlot, type CardVariant, type WalletCardSummary } from "@/lib/wallet";
import { cn } from "@/lib/utils";
import type { FinancialAccount } from "@/types/finance";
import styles from "./wallet-card.module.css";
import { WalletCardArtwork } from "./wallet-card-artwork";
import { WalletCardPattern } from "./wallet-card-pattern";

// Card faces use only the app's own colours; no bank logos or bank colours.
const DARK = "border-transparent bg-surface-inverse text-text-inverse";
const LIGHT = "border-border-default bg-surface-card text-text-primary";
const FACE: Record<CardStyle, Record<CardVariant, string>> = {
  color: { credit: LIGHT, debit: LIGHT, cash: LIGHT, ewallet: LIGHT, other: LIGHT },
  light: { credit: LIGHT, debit: LIGHT, cash: LIGHT, ewallet: LIGHT, other: LIGHT },
  dark: { credit: DARK, debit: DARK, cash: DARK, ewallet: DARK, other: DARK },
};
const ALL_FACE: Record<CardStyle, string> = { color: LIGHT, light: LIGHT, dark: DARK };

const money = (value: number) => `${value < 0 ? "−" : ""}${formatCurrency(Math.abs(value))}`;

const KindBadge = ({ variant }: { variant: CardVariant }) => {
  const Icon = variant === "cash" ? HandIcon : variant === "ewallet" ? PhoneIcon : CardsIcon;
  return <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-full border border-current/30 bg-current/10"><Icon className="size-5" aria-hidden="true" /></span>;
};

const SLOT_CLASS: Record<CardAccentSlot, string> = { 1: "wallet-card-slot-1", 2: "wallet-card-slot-2", 3: "wallet-card-slot-3", 4: "wallet-card-slot-4", 5: "wallet-card-slot-5", 6: "wallet-card-slot-6" };

/** Filled, tapered ink paths from the app's Notionaly-style illustration set.
 * Keep the artwork monochrome and unframed; currentColor adapts the ink to the app theme.
 * Reference: https://github.com/niyamvora/niyam-notionaly/blob/main/skill/references/style-dna.md
 */
const WalletArtwork = ({ artwork }: { artwork: CardArtwork }) =>
  <span aria-hidden="true" className={styles.artwork}><WalletCardArtwork artwork={artwork} /></span>;

const Face = ({ face, slot, cardStyle, design, variant, className, style, children }: { face: string; slot: CardAccentSlot; cardStyle: CardStyle; design: WalletCardDesign; variant?: CardVariant; className?: string; style?: CSSProperties; children: React.ReactNode }) =>
  <div data-hero-card={face.includes("surface-inverse") ? "" : undefined} data-card-style={cardStyle} data-card-pattern={design.pattern} data-card-artwork={design.artwork} data-card-tone={design.tone} data-card-variant={variant} style={style}
    className={cn("relative flex aspect-[1.586/1] w-full flex-col overflow-hidden rounded-container-md border text-left", styles.face, SLOT_CLASS[designAccentSlot(design.tone, slot)], face, className)}>
    <span aria-hidden="true" className={styles.decoration}><WalletCardPattern pattern={design.pattern} className={styles.pattern} /></span>
    <div className={cn("relative flex min-h-0 flex-1 flex-col justify-between", styles.content)}>{children}</div>
  </div>;

/** One account drawn as a card. Presentational: the stack decides how it moves and what a click does. */
export function WalletCard({ account, summary, cardStyle, design = DEFAULT_CARD_DESIGN, accentSlot, className, style }: { account: FinancialAccount; summary: WalletCardSummary; cardStyle: CardStyle; design?: WalletCardDesign; accentSlot?: CardAccentSlot; className?: string; style?: CSSProperties }) {
  const statement = summary.statement?.status === "ready" ? summary.statement : null;
  const credit = summary.variant === "credit";
  const amount = credit ? (summary.owed === null ? null : formatCurrency(summary.owed)) : summary.balance === null ? null : money(summary.balance);
  const slot = accentSlot ?? cardAccentSlot(account.id);
  const contactless = summary.variant === "credit" || summary.variant === "debit";
  if (contactless) return <Face face={FACE[cardStyle][summary.variant]} slot={slot} cardStyle={cardStyle} design={design} variant={summary.variant} className={className} style={style}>
    <div className="flex min-w-0 items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-2.5">
        <span aria-hidden="true" className={styles.issuerMark}>{account.institution?.trim().slice(0, 1) || "V"}</span>
        <span className="truncate text-label-sm font-semibold" title={account.institution || "vaultessed"}>{account.institution || "vaultessed"}</span>
      </div>
      <span className={cn("shrink-0 text-caption font-medium", styles.typeBadge)}>{credit ? "CREDIT" : "DEBIT"}</span>
    </div>
    <div className={styles.identity}>
      <WalletArtwork artwork={design.artwork} />
      {account.numberLast4 ? <span className="flex min-w-0 items-center gap-3 font-mono text-body-md tabular-nums" aria-label={`เลขท้ายบัตร ${account.numberLast4}`}>
        <span aria-hidden="true" className={styles.numberMask}>{Array.from({ length: 4 }, (_, i) => <span key={i} />)}</span>
        <span className="tracking-widest">{account.numberLast4}</span>
      </span> : null}
    </div>
    <div className={styles.footer}>
      <svg aria-hidden="true" viewBox="0 0 400 8" preserveAspectRatio="none" className={styles.divider} fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round"><path d="M2 4C75 0 134 8 207 4S339 1 398 4" /></svg>
      <div className="min-w-0">
        <span className="mb-1 flex items-center gap-2 text-caption wallet-text-muted">{credit ? "บัตรเครดิต" : "บัตรเดบิต"}{account.isDefault ? <span className={styles.defaultBadge}>หลัก</span> : null}</span>
        <span className="block truncate text-label-sm font-semibold" title={account.name}>{account.name}</span>
      </div>
      <div className={cn("min-w-0 text-right tabular-nums", styles.balance)}>
        <span className="mb-1 block text-caption wallet-text-muted">{credit ? "ยอดค้างชำระ" : "ยอดคงเหลือ"}</span>
        <span className="block truncate text-heading-md font-semibold tracking-tight" title={amount ?? undefined}>{amount ?? "ยังไม่ระบุยอด"}</span>
      </div>
    </div>
    {credit && statement && statement.outstanding > 0 ? <span className={cn("block truncate text-caption wallet-text-muted", styles.statement)} title={`รอบบิล ${formatCurrency(statement.outstanding)} · ครบกำหนด ${formatDate(statement.dueDate)}`}>รอบบิล {formatCurrency(statement.outstanding)} · ครบกำหนด {formatDate(statement.dueDate)}</span> : null}
  </Face>;
  return <Face face={FACE[cardStyle][summary.variant]} slot={slot} cardStyle={cardStyle} design={design} variant={summary.variant} className={className} style={style}>
    <span className="flex items-start justify-between gap-3">
      <span className="min-w-0">
        <span className="block truncate text-caption font-semibold uppercase tracking-wide">{account.institution || CARD_TYPE_LABEL[summary.variant]}</span>
        {account.institution ? <span className="block truncate text-caption wallet-text-muted">{CARD_TYPE_LABEL[summary.variant]}</span> : null}
      </span>
      <KindBadge variant={summary.variant} />
    </span>
    <span className={styles.spotRow}><WalletArtwork artwork={design.artwork} /></span>
    {account.numberLast4 ? <span className="block font-mono text-body-sm tracking-widest wallet-text-soft tabular-nums">•••• {account.numberLast4}</span> : null}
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
export function AllAccountsCard({ total, count, cardStyle, design = DEFAULT_CARD_DESIGN, className, style }: { total: number | null; count: number; cardStyle: CardStyle; design?: WalletCardDesign; className?: string; style?: CSSProperties }) {
  return <Face face={ALL_FACE[cardStyle]} slot={6} cardStyle={cardStyle} design={design} className={className} style={style}>
    <span className="flex items-start justify-between gap-3">
      <span className="min-w-0">
        <span className="block truncate text-caption font-semibold uppercase tracking-wide">ทุกบัญชี</span>
        <span className="block truncate text-caption wallet-text-muted">รวม {count} บัญชี</span>
      </span>
      <KindBadge variant="other" />
    </span>
    <span className={styles.spotRow}><WalletArtwork artwork={design.artwork} /></span>
    <span className="flex items-end justify-between gap-3 tabular-nums">
      {total === null ? <span className="text-sm wallet-text-muted">ตั้งยอดตั้งต้นให้ครบเพื่อดูยอดรวม</span> : <span className="min-w-0"><span className="block text-caption wallet-text-muted">ยอดรวม</span><span className="block truncate text-heading-md font-semibold leading-tight sm:text-heading-lg">{money(total)}</span></span>}
      <span className="shrink-0 text-right text-caption wallet-text-muted">{count} บัญชี</span>
    </span>
  </Face>;
}
