import Link from "next/link";
import { ListIcon } from "@pongpakbn/icons";
import { Progress } from "@pongpakbn/ui";
import { EmptyState } from "@/components/shared/empty-state";
import { cardSetupHint, statementPayState } from "@/lib/card-statement";
import { toBangkokISODate } from "@/lib/finance-calc";
import { formatCategory, formatCurrency, formatDate, formatDayMonth } from "@/lib/format";
import { CARD_TYPE_LABEL, maskedNumber, type AccountDetail, type WalletCardSummary } from "@/lib/wallet";
import type { FinancialAccount, RecurringBill } from "@/types/finance";
import { plural } from "@/lib/plural";

const Section = ({ title, children }: { title: string; children: React.ReactNode }) =>
  <section className="space-y-2"><h3 className="text-label-md text-text-secondary">{title}</h3>{children}</section>;

const Row = ({ label, value }: { label: string; value: React.ReactNode }) =>
  <div className="flex justify-between gap-3 py-2 text-sm"><dt className="text-text-secondary">{label}</dt><dd className="min-w-0 text-right tabular-nums">{value}</dd></div>;

type ReadyStatement = Extract<NonNullable<WalletCardSummary["statement"]>, { status: "ready" }>;

/** How much of this cycle's statement is paid; the words carry the state, so the bar's tone is never the only signal. */
function StatementProgress({ statement }: { statement: ReadyStatement }) {
  const state = statementPayState(statement, toBangkokISODate(new Date()));
  if (!state) return <p className="text-sm text-text-secondary">Nothing owed this cycle</p>;
  return <div className="space-y-1.5">
    <Progress value={state.percent} label={`${state.percent}% of the statement balance paid`} labelHidden size="sm" tone={state.tone} />
    <p className="flex flex-wrap justify-between gap-x-3 text-caption text-text-secondary"><span>Paid {state.percent}%</span><span>{state.label}</span></p>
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
        <span className="shrink-0 rounded-full border px-2 py-0.5 text-xs text-text-secondary">{account.isDefault ? "Default" : CARD_TYPE_LABEL[summary.variant]}</span>
      </div>
      <Section title="Card details">
        <dl className="divide-y">
          <Row label="Last 4 digits" value={maskedNumber(account) ?? "Not set"} />
          <Row label="Opening balance" value={account.openingBalance == null ? "Not set" : <>{formatCurrency(account.openingBalance)}{account.openingBalanceDate ? <span className="block text-caption text-text-secondary">at the end of {formatDate(account.openingBalanceDate)}</span> : null}</>} />
          {summary.variant === "credit" ? <>
            <Row label="Statement day" value={account.statementDay ? `Day ${account.statementDay} of each month` : "Not set"} />
            <Row label="Payment due day" value={account.dueDay ? `Day ${account.dueDay} of each month` : "Not set"} />
          </> : null}
          {detail.statementBalance ? <Row label="Latest statement balance" value={<>{formatCurrency(detail.statementBalance.amount)}<span className="block text-xs text-text-secondary">on {formatDate(detail.statementBalance.date)} · as printed by the bank</span></>} /> : null}
          <Row label="This month" value={`${plural(detail.monthCount, "entry", "entries")}`} />
          <Row label="Last used" value={detail.lastActivity ? formatDate(detail.lastActivity) : "No entries yet"} />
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
    statement && parts.includes("statement") ? <Section key="statement" title="This billing cycle">
      {statement.status === "ready" ? <><StatementProgress statement={statement} /><dl className="divide-y">
        <Row label="Closed on" value={formatDate(statement.statementDate)} />
        <Row label="Statement balance" value={formatCurrency(statement.statementAmount)} />
        <Row label="Paid" value={formatCurrency(statement.paid)} />
        <Row label={`Pay by ${formatDate(statement.dueDate)}`} value={<span className="font-medium">{formatCurrency(statement.outstanding)}</span>} />
      </dl></> : <p className="text-sm text-text-secondary">{cardSetupHint(statement.missing)}</p>}
    </Section> : null,
    detail.topCategories.length && parts.includes("categories") ? <Section key="categories" title="Where the money went this month">
      <ul className="space-y-3 text-sm">{detail.topCategories.map(row => {
        const share = detail.monthSpend > 0 ? Math.min(100, Math.max(0, Math.round((row.total / detail.monthSpend) * 100))) : 0;
        return <li key={row.category} className="space-y-1.5">
          <div className="flex justify-between gap-3"><span className="truncate">{formatCategory(row.category)}</span><span className="shrink-0 tabular-nums">{formatCurrency(row.total)}<span className="ml-2 text-caption text-text-secondary">{share}%</span></span></div>
          <Progress value={share} label={`${formatCategory(row.category)}, ${share}% of this month’s expenses`} labelHidden size="sm" />
        </li>;
      })}</ul>
    </Section> : null,
    !parts.includes("recent") ? null : <Section key="recent" title="Latest entries">
      {detail.recent.length ? <ul className="divide-y text-sm">{detail.recent.map(row => <li key={row.id} className="flex justify-between gap-3 py-2">
        <span className="min-w-0 truncate">{row.label}<span className="ml-2 text-caption text-text-secondary">{formatDayMonth(row.date)}</span></span>
        <span className="tabular-nums">{row.direction === "in" ? "+" : "−"}{formatCurrency(row.amount)}</span></li>)}</ul>
        : <EmptyState size="sm" icon={<ListIcon className="size-6" aria-hidden="true" />} title="No entries for this account yet" />}
      {onShowAllTransactions
        ? detail.recent.length ? <p className="pt-1"><button type="button" onClick={onShowAllTransactions} className={LINK}>View all entries</button></p> : null
        : <p className="flex flex-wrap gap-x-4 gap-y-1 pt-1">
          <Link href={`/expenses?account=${encodeURIComponent(accountId)}`} className={LINK}>View all expenses for this account</Link>
          <Link href={`/incomes?account=${encodeURIComponent(accountId)}`} className={LINK}>View income</Link>
        </p>}
    </Section>,
    bills.length && parts.includes("bills") ? <Section key="bills" title={`Bills linked to this card (${bills.length})`}>
      <ul className="divide-y text-sm">{bills.map(b => <li key={b.id} className="flex justify-between gap-3 py-2"><span className="truncate">{b.name}{b.cardAccountId ? " · card payment" : ""}</span><span className="tabular-nums">{formatCurrency(b.amount)}</span></li>)}</ul>
      <p className="pt-1"><Link href={`/bills?account=${encodeURIComponent(accountId)}`} className={LINK}>View all bills for this account</Link></p>
    </Section> : null,
  ].filter(Boolean);
  if (!cards.length) return null;
  return <div className={`grid grid-cols-1 gap-6 ${cards.length > 1 ? "lg:grid-cols-2" : ""}`}>{cards.map((card, i) => <div key={i} className={CARD}>{card}</div>)}</div>;
}
