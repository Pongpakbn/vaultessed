import Link from "next/link";
import { ListIcon } from "@pongpakbn/icons";
import { Progress } from "@pongpakbn/ui";
import { EmptyState } from "@/components/shared/empty-state";
import { cardSetupHint, statementPayState } from "@/lib/card-statement";
import { toBangkokISODate } from "@/lib/finance-calc";
import { formatCategory, formatCurrency, formatDate, formatDayMonth } from "@/lib/format";
import { CARD_TYPE_LABEL, maskedNumber, type AccountDetail, type WalletCardSummary } from "@/lib/wallet";
import type { FinancialAccount, RecurringBill } from "@/types/finance";

const Section = ({ title, children }: { title: string; children: React.ReactNode }) =>
  <section className="space-y-2"><h3 className="text-label-md text-text-secondary">{title}</h3>{children}</section>;

const Row = ({ label, value }: { label: string; value: React.ReactNode }) =>
  <div className="flex justify-between gap-3 py-2 text-sm"><dt className="text-text-secondary">{label}</dt><dd className="min-w-0 text-right tabular-nums">{value}</dd></div>;

type ReadyStatement = Extract<NonNullable<WalletCardSummary["statement"]>, { status: "ready" }>;

/** How much of this cycle's statement is paid; the words carry the state, so the bar's tone is never the only signal. */
function StatementProgress({ statement }: { statement: ReadyStatement }) {
  const state = statementPayState(statement, toBangkokISODate(new Date()));
  if (!state) return <p className="text-sm text-text-secondary">ไม่มียอดค้างในรอบนี้</p>;
  return <div className="space-y-1.5">
    <Progress value={state.percent} label={`จ่ายแล้ว ${state.percent}% ของยอดตอนปิดรอบ`} labelHidden size="sm" tone={state.tone} />
    <p className="flex flex-wrap justify-between gap-x-3 text-caption text-text-secondary"><span>จ่ายแล้ว {state.percent}%</span><span>{state.label}</span></p>
  </div>;
}

const LINK = "text-sm text-text-link underline";

const CARD = "rounded-container-md border bg-surface-card p-4 sm:p-5";
const PANEL = `${CARD} flex h-full flex-col justify-between gap-5`;

/** The right-hand summary beside the card stack: who the card is and its facts. The longer lists live in CardSections. */
export function CardInfoPanel({ account, summary, detail }: { account: FinancialAccount; summary: WalletCardSummary; detail: AccountDetail }) {
  return <div className={PANEL}>
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="truncate text-heading-sm font-semibold">{account.name}</h2>
          <p className="text-sm text-text-secondary">{CARD_TYPE_LABEL[summary.variant]}{account.institution ? ` · ${account.institution}` : ""}</p>
        </div>
        <span className="shrink-0 rounded-full border px-2 py-0.5 text-xs text-text-secondary">{account.isDefault ? "บัญชีหลัก" : CARD_TYPE_LABEL[summary.variant]}</span>
      </div>
      <Section title="ข้อมูลบัตร">
        <dl className="divide-y">
          <Row label="เลขท้าย" value={maskedNumber(account) ?? "ยังไม่ระบุ"} />
          <Row label="ยอดตั้งต้น" value={account.openingBalance == null ? "ยังไม่ตั้ง" : <>{formatCurrency(account.openingBalance)}{account.openingBalanceDate ? <span className="block text-caption text-text-secondary">ณ สิ้นวัน {formatDate(account.openingBalanceDate)}</span> : null}</>} />
          {summary.variant === "credit" ? <>
            <Row label="วันตัดรอบ" value={account.statementDay ? `ทุกวันที่ ${account.statementDay}` : "ยังไม่ตั้ง"} />
            <Row label="วันครบกำหนดชำระ" value={account.dueDay ? `ทุกวันที่ ${account.dueDay}` : "ยังไม่ตั้ง"} />
          </> : null}
          {detail.statementBalance ? <Row label="ยอดตาม Statement ล่าสุด" value={<>{formatCurrency(detail.statementBalance.amount)}<span className="block text-xs text-text-secondary">ณ {formatDate(detail.statementBalance.date)} · ตามที่ธนาคารพิมพ์ไว้</span></>} /> : null}
          <Row label="รายการเดือนนี้" value={`${detail.monthCount} รายการ`} />
          <Row label="ใช้ล่าสุด" value={detail.lastActivity ? formatDate(detail.lastActivity) : "ยังไม่มีรายการ"} />
        </dl>
      </Section>
    </div>
  </div>;
}

/** The sections below the card stack for the chosen card: statement cycle, spending, recent activity, linked bills. */
export type CardSectionPart = "statement" | "categories" | "recent" | "bills";

/** `parts` picks which sections to draw; the card's overview tab leaves out the lists that have tabs of their own. */
export function CardSections({ accountId, summary, detail, bills, parts = ["statement", "categories", "recent", "bills"], onShowAllTransactions }: { accountId: string; summary: WalletCardSummary; detail: AccountDetail; bills: Pick<RecurringBill, "id" | "name" | "amount" | "cardAccountId">[]; parts?: CardSectionPart[]; /** When given, the recent list ends in a button to it (the card page's own transactions tab) instead of links out. */ onShowAllTransactions?: () => void }) {
  const statement = summary.statement;
  const cards = [
    statement && parts.includes("statement") ? <Section key="statement" title="รอบบิลนี้">
      {statement.status === "ready" ? <><StatementProgress statement={statement} /><dl className="divide-y">
        <Row label="ปิดรอบเมื่อ" value={formatDate(statement.statementDate)} />
        <Row label="ยอดตอนปิดรอบ" value={formatCurrency(statement.statementAmount)} />
        <Row label="จ่ายแล้ว" value={formatCurrency(statement.paid)} />
        <Row label={`ต้องจ่ายภายใน ${formatDate(statement.dueDate)}`} value={<span className="font-medium">{formatCurrency(statement.outstanding)}</span>} />
      </dl></> : <p className="text-sm text-text-secondary">{cardSetupHint(statement.missing)}</p>}
    </Section> : null,
    detail.topCategories.length && parts.includes("categories") ? <Section key="categories" title="ใช้ไปกับอะไรเดือนนี้">
      <ul className="space-y-3 text-sm">{detail.topCategories.map(row => {
        const share = detail.monthSpend > 0 ? Math.min(100, Math.max(0, Math.round((row.total / detail.monthSpend) * 100))) : 0;
        return <li key={row.category} className="space-y-1.5">
          <div className="flex justify-between gap-3"><span className="truncate">{formatCategory(row.category)}</span><span className="shrink-0 tabular-nums">{formatCurrency(row.total)}<span className="ml-2 text-caption text-text-secondary">{share}%</span></span></div>
          <Progress value={share} label={`${formatCategory(row.category)} ${share}% ของรายจ่ายเดือนนี้`} labelHidden size="sm" />
        </li>;
      })}</ul>
    </Section> : null,
    !parts.includes("recent") ? null : <Section key="recent" title="รายการล่าสุด">
      {detail.recent.length ? <ul className="divide-y text-sm">{detail.recent.map(row => <li key={row.id} className="flex justify-between gap-3 py-2">
        <span className="min-w-0 truncate">{row.label}<span className="ml-2 text-caption text-text-secondary">{formatDayMonth(row.date)}</span></span>
        <span className="tabular-nums">{row.direction === "in" ? "+" : "−"}{formatCurrency(row.amount)}</span></li>)}</ul>
        : <EmptyState size="sm" icon={<ListIcon className="size-6" aria-hidden="true" />} title="ยังไม่มีรายการที่ระบุบัญชีนี้" />}
      {onShowAllTransactions
        ? detail.recent.length ? <p className="pt-1"><button type="button" onClick={onShowAllTransactions} className={LINK}>ดูรายการทั้งหมด</button></p> : null
        : <p className="flex flex-wrap gap-x-4 gap-y-1 pt-1">
          <Link href={`/expenses?account=${encodeURIComponent(accountId)}`} className={LINK}>ดูรายจ่ายทั้งหมดของบัญชีนี้</Link>
          <Link href={`/incomes?account=${encodeURIComponent(accountId)}`} className={LINK}>ดูรายรับ</Link>
        </p>}
    </Section>,
    bills.length && parts.includes("bills") ? <Section key="bills" title={`บิลที่ผูกกับบัตรนี้ (${bills.length})`}>
      <ul className="divide-y text-sm">{bills.map(b => <li key={b.id} className="flex justify-between gap-3 py-2"><span className="truncate">{b.name}{b.cardAccountId ? " · ค่าบัตร" : ""}</span><span className="tabular-nums">{formatCurrency(b.amount)}</span></li>)}</ul>
      <p className="pt-1"><Link href={`/bills?account=${encodeURIComponent(accountId)}`} className={LINK}>ดูบิลทั้งหมดของบัญชีนี้</Link></p>
    </Section> : null,
  ].filter(Boolean);
  if (!cards.length) return null;
  return <div className={`grid gap-6 ${cards.length > 1 ? "lg:grid-cols-2" : ""}`}>{cards.map((card, i) => <div key={i} className={CARD}>{card}</div>)}</div>;
}
