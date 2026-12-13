import Link from "next/link";

import { ListIcon } from "@pongpakbn/icons";
import { EmptyState } from "@/components/shared/empty-state";
import { buttonVariants } from "@/components/ui/button";
import type { CardDueRow } from "@/lib/card-statement";
import { cardSetupHint } from "@/lib/card-statement";
import { formatCategory, formatCurrency, formatDate, formatDayMonth } from "@/lib/format";
import { CARD_TYPE_LABEL, maskedNumber, type AccountDetail, type WalletCardSummary } from "@/lib/wallet";
import type { FinancialAccount, RecurringBill } from "@/types/finance";

const Section = ({ title, children }: { title: string; children: React.ReactNode }) =>
  <section className="space-y-2"><h3 className="text-label-md text-text-secondary">{title}</h3>{children}</section>;

const Row = ({ label, value }: { label: string; value: React.ReactNode }) =>
  <div className="flex justify-between gap-3 py-2 text-sm"><dt className="text-text-secondary">{label}</dt><dd className="min-w-0 text-right tabular-nums">{value}</dd></div>;

const NavBar = ({ monthStart }: { monthStart: string }) => <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-4">
  <div className="flex flex-wrap gap-2">
    <Link href="/expenses" className={buttonVariants({ variant: "outline", size: "sm" })}>รายจ่าย</Link>
    <Link href="/incomes" className={buttonVariants({ variant: "outline", size: "sm" })}>รายรับ</Link>
    <Link href="/reports" className={buttonVariants({ variant: "outline", size: "sm" })}>รายงาน</Link>
    <Link href="/bills" className={buttonVariants({ variant: "outline", size: "sm" })}>บิล</Link>
  </div>
  <Link href={`/accounts?month=${monthStart}`} className={buttonVariants({ variant: "ghost", size: "sm" })}>จัดการบัญชี</Link>
</div>;

const CARD = "rounded-container-md border bg-surface-card p-4 sm:p-5";
const PANEL = `${CARD} flex h-full flex-col justify-between gap-5`;

/** The right-hand summary beside the card stack: who the card is and its facts. The longer lists live in CardSections. */
export function CardInfoPanel({ account, summary, detail, monthStart }: { account: FinancialAccount; summary: WalletCardSummary; detail: AccountDetail; monthStart: string }) {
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
          <Row label="ยอดตั้งต้น" value={account.openingBalance == null ? "ยังไม่ตั้ง" : <>{formatCurrency(account.openingBalance)}{account.openingBalanceDate ? <span className="block text-caption text-text-secondary">ณ {formatDate(account.openingBalanceDate)}</span> : null}</>} />
          {summary.variant === "credit" ? <>
            <Row label="วันตัดรอบ" value={account.statementDay ? `ทุกวันที่ ${account.statementDay}` : "ยังไม่ตั้ง"} />
            <Row label="วันครบกำหนดชำระ" value={account.dueDay ? `ทุกวันที่ ${account.dueDay}` : "ยังไม่ตั้ง"} />
          </> : null}
          <Row label="รายการเดือนนี้" value={`${detail.monthCount} รายการ`} />
          <Row label="ใช้ล่าสุด" value={detail.lastActivity ? formatDate(detail.lastActivity) : "ยังไม่มีรายการ"} />
        </dl>
      </Section>
    </div>
    <NavBar monthStart={monthStart} />
  </div>;
}

/** The sections below the card stack for the chosen card: statement cycle, spending, recent activity, linked bills. */
export function CardSections({ summary, detail, bills }: { summary: WalletCardSummary; detail: AccountDetail; bills: Pick<RecurringBill, "id" | "name" | "amount" | "cardAccountId">[] }) {
  const statement = summary.statement;
  const cards = [
    statement ? <Section key="statement" title="รอบบิลนี้">
      {statement.status === "ready" ? <dl className="divide-y">
        <Row label="ปิดรอบเมื่อ" value={formatDate(statement.statementDate)} />
        <Row label="ยอดตอนปิดรอบ" value={formatCurrency(statement.statementAmount)} />
        <Row label="จ่ายแล้ว" value={formatCurrency(statement.paid)} />
        <Row label={`ต้องจ่ายภายใน ${formatDate(statement.dueDate)}`} value={<span className="font-medium">{formatCurrency(statement.outstanding)}</span>} />
      </dl> : <p className="text-sm text-text-secondary">{cardSetupHint(statement.missing)}</p>}
    </Section> : null,
    detail.topCategories.length ? <Section key="categories" title="ใช้ไปกับอะไรเดือนนี้">
      <ul className="divide-y text-sm">{detail.topCategories.map(row => <li key={row.category} className="flex justify-between gap-3 py-2"><span className="truncate">{formatCategory(row.category)}</span><span className="tabular-nums">{formatCurrency(row.total)}</span></li>)}</ul>
    </Section> : null,
    <Section key="recent" title="รายการล่าสุด">
      {detail.recent.length ? <ul className="divide-y text-sm">{detail.recent.map(row => <li key={row.id} className="flex justify-between gap-3 py-2">
        <span className="min-w-0 truncate">{row.label}<span className="ml-2 text-caption text-text-secondary">{formatDayMonth(row.date)}</span></span>
        <span className="tabular-nums">{row.direction === "in" ? "+" : "−"}{formatCurrency(row.amount)}</span></li>)}</ul>
        : <EmptyState size="sm" icon={<ListIcon className="size-6" aria-hidden="true" />} title="ยังไม่มีรายการที่ระบุบัญชีนี้" />}
    </Section>,
    bills.length ? <Section key="bills" title={`บิลที่ผูกกับบัตรนี้ (${bills.length})`}>
      <ul className="divide-y text-sm">{bills.map(b => <li key={b.id} className="flex justify-between gap-3 py-2"><span className="truncate">{b.name}{b.cardAccountId ? " · ค่าบัตร" : ""}</span><span className="tabular-nums">{formatCurrency(b.amount)}</span></li>)}</ul>
    </Section> : null,
  ].filter(Boolean);
  return <div className={`grid gap-6 ${cards.length > 1 ? "lg:grid-cols-2" : ""}`}>{cards.map((card, i) => <div key={i} className={CARD}>{card}</div>)}</div>;
}

/** The right-hand summary while "all accounts" is chosen: what is where. */
export function AllAccountsInfoPanel({ accounts, monthStart }: { accounts: FinancialAccount[]; monthStart: string }) {
  const count = (variant: string) => accounts.filter(a => (variant === "credit" ? a.kind === "credit_card" : variant === "bank" ? a.kind === "bank" : a.kind !== "credit_card" && a.kind !== "bank")).length;
  return <div className={PANEL}>
    <div className="space-y-5">
      <div><h2 className="text-heading-sm font-semibold">ทุกบัญชี</h2><p className="text-sm text-text-secondary">หน้าอื่นแสดงข้อมูลรวมทุกบัญชี</p></div>
      <Section title="ที่มี">
        <dl className="divide-y">
          <Row label="บัญชีธนาคาร" value={`${count("bank")} บัญชี`} />
          <Row label="บัตรเครดิต" value={`${count("credit")} ใบ`} />
          <Row label="เงินสด e-wallet อื่น ๆ" value={`${count("other")} บัญชี`} />
        </dl>
      </Section>
    </div>
    <NavBar monthStart={monthStart} />
  </div>;
}

/** Below the card stack while "all accounts" is chosen: what is coming due, and rows with no account. */
export function AllAccountsSections({ dueRows, unassigned, monthStart }: { dueRows: CardDueRow[]; unassigned: number; monthStart: string }) {
  return <div className={`grid gap-6 ${unassigned > 0 ? "lg:grid-cols-2" : ""}`}>
    <div className={CARD}><Section title="บัตรเครดิตที่ใกล้ครบกำหนด">
      {dueRows.length ? <ul className="divide-y text-sm">{dueRows.map(row => <li key={row.id} className="flex justify-between gap-3 py-2"><span className="min-w-0 truncate">{row.name}<span className="ml-2 text-xs text-text-secondary">{formatDate(row.dueDate)}</span></span><span className="tabular-nums">{formatCurrency(row.amount)}</span></li>)}</ul>
        : <EmptyState size="sm" variant="cleared" title="ไม่มียอดบัตรเครดิตที่ต้องจ่ายตอนนี้" />}
    </Section></div>
    {unassigned > 0 ? <div className={CARD}><Section title="รายการที่ยังไม่ระบุบัญชี">
      <p className="text-sm text-text-secondary">เดือนนี้มี <Link className="text-text-brand underline" href={`/expenses?account=none&month=${monthStart}`}>{unassigned} รายการ</Link> ที่ยังไม่ระบุบัญชี</p>
    </Section></div> : null}
  </div>;
}
