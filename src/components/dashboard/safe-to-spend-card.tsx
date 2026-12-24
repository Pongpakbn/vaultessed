"use client";

// Safe-to-spend hero card. The number arrives PRE-COMPUTED from
// @/lib/data/dashboard (never calculated here). States:
//   • result + not loading → full breakdown
//   • result while refreshing → keep showing the last numbers
//   • null + loading        → loading placeholder
//   • null + not loading    → setup state (never fake numbers)

import { AlertCircleIcon, CheckCircleIcon, InfoIcon, SettingsIcon } from "@pongpakbn/icons";
import { Popover, PopoverContent, PopoverTrigger } from "@pongpakbn/ui";
import { SignedAmount } from "@/components/shared/signed-amount";
import Link from "next/link";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";

import { CatScene, catSceneFor, type CatSceneName } from "@/components/dashboard/cat-scene";
import { SafeToSpendDonut } from "@/components/dashboard/safe-to-spend-donut";
import { RollingCounter } from "@/components/shared/rolling-counter";
import { UnclearEntriesHint } from "@/components/shared/unclear-entries-hint";
import { StatementDayHint } from "@/components/shared/statement-day-hint";
import { StatCard } from "@/components/shared/stat-card";
import { Skeleton } from "@/components/ui/skeleton";
import { buttonVariants } from "@/components/ui/button";
import { CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatCurrency, formatDate } from "@/lib/format";
import { toBangkokISODate } from "@/lib/finance-calc";
import { dailyPace, isNearWindowEnd } from "@/lib/daily-pace";
import type { FinancialAccount, SafeToSpendResult } from "@/types/finance";
import { plural } from "@/lib/plural";

const STATUS_META: Record<
  SafeToSpendResult["status"],
  { label: string; icon: typeof CheckCircleIcon }
> = {
  safe: { label: "On track", icon: CheckCircleIcon },
  caution: { label: "Be careful", icon: AlertCircleIcon },
  at_risk: { label: "Risk of overspending", icon: AlertCircleIcon },
};

/** Words beside the cat, or above it when the card is narrow. The full-row wrapper in SafeToSpendCard is the container. */
function BesideCat({ scene, children }: { scene: CatSceneName; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-4 overflow-hidden @[40rem]:flex-row @[40rem]:items-center @[40rem]:justify-between">
      <div className="min-w-0 space-y-4">{children}</div>
      <CatScene scene={scene} className="relative self-center" />
    </div>
  );
}

function SafeToSpendCardBody({
  stats,
  result,
  calculatedAt,
  loading = false,
  demo = false,
  canSignIn = true,
  accountsMissing = null,
  accounts,
}: {
  result: SafeToSpendResult | null;
  calculatedAt: Date;
  loading?: boolean;
  /** Sample mode cannot save finance settings, so the setup link would lead to a locked page. */
  demo?: boolean;
  /** False when sign-in is not set up in this environment: the demo note then has no login link. */
  canSignIn?: boolean;
  /** Balance source is "accounts" but some accounts have no opening balance yet: names of those accounts. */
  accountsMissing?: string[] | null;
  /** Names the cards that need a statement day. */
  accounts?: Pick<FinancialAccount, "id" | "name">[];
  /** The month-in-numbers StatCards; the bento puts them in the hero's own grid. */
  stats?: ReactNode;
}) {
  const r = result; // narrowed copy for JSX guards below
  const isSetup = !loading && r === null;
  const isLoading = loading && r === null;

  if (isSetup && accountsMissing?.length) return <section aria-label="Safe to spend" className="rounded-container-md border bg-surface-card p-4 sm:p-5 text-text-primary"><BesideCat scene="setup">
    <h2 className="flex items-center gap-2 text-heading-sm"><InfoIcon className="size-4 shrink-0 text-text-brand" aria-hidden="true" />Set the opening balance of {plural(accountsMissing.length, "account")}</h2>
    <p className="text-sm text-text-secondary">The balance now comes from your accounts, so every account needs an opening balance. Still missing: {accountsMissing.join(", ")}</p>
    <Link href="/wallet?view=manage" className={buttonVariants({ variant: "outline" })}>Set balances on the accounts page</Link>
  </BesideCat></section>;

  // Setup explains why no spendable amount is shown; never substitute
  // recorded monthly cash flow for an actual balance checkpoint.
  if (isSetup) {
    return (
      <section aria-label="Safe to spend" className="rounded-container-md border bg-surface-card p-4 sm:p-5 text-text-primary"><BesideCat scene="setup">
        <h2 className="flex items-center gap-2 text-heading-sm"><InfoIcon className="size-4 shrink-0 text-text-brand" aria-hidden="true" />Safe to spend</h2>
        <p className="text-sm text-text-secondary">Enter your actual balance and the money to set aside, and see right away about how much you can spend</p>
        {demo ? (
          canSignIn
            // eslint-disable-next-line @next/next/no-html-link-for-pages -- /auth/login is a route handler that redirects off-site
            ? <p className="text-sm text-text-secondary">You cannot set an actual balance in demo mode. <a href="/auth/login?next=/settings/finance" className="text-text-link underline">Sign in</a> and set your balance, and this card will work out what is safe to spend</p>
            : <p className="text-sm text-text-secondary">You cannot set an actual balance in demo mode (sign-in is not set up in this environment)</p>
        ) : (
          <Link
            href="/settings/finance"
            className={buttonVariants({ variant: "outline" })}
          >
            <SettingsIcon className="size-4" />
            Set up your finances
          </Link>
        )}
      </BesideCat></section>
    );
  }

  // While loading, show a neutral placeholder the size of the common setup card. The hero
  // card below inverts with the theme, so drawing it here flashed a big white block in dark
  // mode before the real card replaced it.
  if (isLoading) {
    return (
      <section aria-label="Safe to spend" aria-busy="true" className="space-y-4 rounded-container-md border bg-surface-card p-4 sm:p-5">
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-4 w-full max-w-md" />
        <Skeleton className="h-10 w-44" />
      </section>
    );
  }

  // What is held back from the balance, in the order the formula takes it away.
  const reserved = r ? [
    { label: "Bills and installments", amount: r.upcomingBills },
    { label: "Reserve", amount: r.safetyBuffer },
    ...(r.plannedSavings > 0 ? [{ label: "Planned savings", amount: r.plannedSavings }] : []),
  ] : [];
  const pace = r ? dailyPace(r.safeToSpend, r.windowEnd, toBangkokISODate(calculatedAt)) : null;
  // Close to payday, bills due just after it would otherwise come as a surprise.
  const laterBills = r?.billsAfterWindow && r.billsAfterWindow.amount > 0 && isNearWindowEnd(r.windowEnd, toBangkokISODate(calculatedAt)) ? r.billsAfterWindow : null;
  const StatusIcon = r ? STATUS_META[r.status].icon : CheckCircleIcon;
  const until = r?.windowEnd ? formatDate(r.windowEnd) : null;

  return (
    // Tiles for the page's bento grid (the page owns the grid): the amount, the month's StatCards, then the calculation donut.
    <>
      <div className="@container relative col-span-2 grid min-h-56 min-w-0 lg:col-span-6 lg:row-span-2">
      <StatCard
        tone="inverse"
        className="h-full"
        label="Safe to spend now"
        icon={r ? <StatusIcon className="size-4" aria-hidden="true" /> : undefined}
        value={r ? <RollingCounter value={r.safeToSpend} /> : "—"}
        hint={r ? (
          <>
            <div className="@[30rem]:w-2/5">
            <span className="mb-1 block font-medium text-text-primary">{STATUS_META[r.status].label}</span>
            {r.safeToSpend < 0 ? `${formatCurrency(Math.abs(r.safeToSpend))} short after bills and money set aside`
              : pace !== null ? `About ${formatCurrency(pace)} a day${until ? ` until ${until}` : ""}`
              : until ? `Until ${until}` : null}
            {laterBills ? <span className="mt-1 block">{formatCurrency(laterBills.amount)} of bills and installments due after that, by {formatDate(laterBills.through)}, is not taken off yet</span> : null}
            {(r.pendingExpenseCount ?? 0) > 0 ? (
              <span className="mt-1 block">{plural(r.pendingExpenseCount ?? 0, "pending entry", "pending entries")} ({formatCurrency(r.pendingExpenseTotal ?? 0)}) not taken off this amount yet</span>
            ) : null}
            <UnclearEntriesHint result={r} className="mt-1 block" />
            <StatementDayHint cardIds={r.cardsNeedingStatementDay} accounts={accounts} className="mt-1 block" />
            </div>
            {/* Room for the cat, which sits under the words on a narrow card. */}
            <div aria-hidden="true" className="h-52 @[30rem]:hidden" />
            {/* Inside the card so it gets the card's colors, but placed against the tile around it. */}
            <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-container-md text-text-inverse">
              <CatScene scene={catSceneFor(r.status)} className="absolute bottom-0 left-1/2 -translate-x-1/2 @[30rem]:left-auto @[30rem]:right-0 @[30rem]:translate-x-0" />
            </div>
          </>
        ) : undefined}
      />
      </div>
      {stats}

      {/* Right: the calculation as a donut; how it is worked out sits behind an info popover (tap works on touch, unlike hover). */}
      {r ? (
        <section aria-label="How safe to spend is calculated" className="flex min-w-0 flex-col rounded-container-md border bg-surface-card p-4 text-text-primary col-span-2 lg:col-span-3 lg:row-span-2 sm:p-5">
          <CardHeader className="p-0 pb-4"><CardTitle>Calculation</CardTitle><CardDescription>Safe to spend and money set aside</CardDescription></CardHeader>
          <div className="min-h-0 flex-1">
          <SafeToSpendDonut
            parts={[{ label: "Safe to spend", amount: Math.max(r.safeToSpend, 0) }, ...reserved]}
            centerLabel={r.safeToSpend < 0 ? "Short" : "Safe to spend"}
            centerValue={formatCurrency(Math.abs(r.safeToSpend))}
            footer={
              <div className="flex flex-wrap items-center justify-between gap-x-2 text-sm">
                <span className="flex items-center gap-0.5 whitespace-nowrap">
                  Estimated balance
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button variant="ghost" size="icon" aria-label="How is this calculated?"><InfoIcon className="size-4" aria-hidden="true" /></Button>
                    </PopoverTrigger>
                    <PopoverContent align="start" className="w-80 p-4">
                      <h3 className="mb-2 text-sm font-medium">How is this calculated?</h3>
                      <p className="mb-2 text-xs text-text-secondary">An estimate from your records, not your bank balance</p>
                  <div className="space-y-2 text-sm text-text-secondary">
                    {(r.overdueBills ?? 0) > 0 ? <p className="text-sm text-text-primary">Includes {formatCurrency(r.overdueBills!)} of overdue bills and installments you have not paid</p> : null}
                    {(r.pendingExpenseCount ?? 0) > 0 ? <p className="text-sm text-feedback-warning-foreground">{plural(r.pendingExpenseCount ?? 0, "pending entry", "pending entries")} ({formatCurrency(r.pendingExpenseTotal ?? 0)}) not taken off this amount yet</p> : null}
                    {r.expectedIncome > 0 ? <p className="rounded-container-sm bg-background-subtle p-3 text-sm text-text-primary">Forecast after income arrives{r.nextIncomeDate ? ` ${formatDate(r.nextIncomeDate)}` : ""}: {formatCurrency(r.projectedAfterIncome ?? r.safeToSpend + r.expectedIncome)} · the expected income of {formatCurrency(r.expectedIncome)} is not in safe to spend yet</p> : null}
                    {r.balanceSource === "accounts" ? <p>
                      Estimated balance = total of all your accounts (opening balances + entries tagged to an account + transfers). Credit card debt lowers it
                      {(r.unplacedEntries ?? 0) > 0 ? <> · {plural(r.unplacedEntries ?? 0, "entry", "entries")} without an account not counted yet <Link href="/expenses?account=none" className="text-text-link underline">Tag accounts</Link></> : null}
                    </p> : <p>
                      Estimated balance = the balance you saved ({formatCurrency(r.currentBalance)}) on{" "}
                      {new Date(r.balanceAsOf).toLocaleString("en-GB", { timeZone: "Asia/Bangkok", dateStyle: "medium", timeStyle: "short" })}
                      {r.spentSinceBalance > 0 ? ` − ${formatCurrency(r.spentSinceBalance)} spent since then` : ""}
                      {r.receivedSinceBalance > 0 ? ` + ${formatCurrency(r.receivedSinceBalance)} received since then` : ""}
                      {(r.unclearExpenses ?? 0) > 0 ? ` − ${formatCurrency(r.unclearExpenses!)} that may already be in it` : ""}
                    </p>}
                    <p>
                      {r.safeToSpend < 0
                        ? `Below zero because bills due plus the reserve${r.plannedSavings > 0 ? " and planned savings" : ""} (${formatCurrency(r.upcomingBills + r.safetyBuffer + r.plannedSavings)}) are more than what you have now (${formatCurrency(r.liveBalance)}): ${formatCurrency(Math.abs(r.safeToSpend))} short`
                        : `Calculated on ${formatDate(toBangkokISODate(calculatedAt))} · Formula: estimated balance − upcoming or overdue bills and installments − reserve${r.plannedSavings > 0 ? " − planned savings" : ""}`}
                    </p>
                    <Link href="/settings/finance" className="inline-flex min-h-11 items-center gap-2 text-sm text-text-link underline">
                      <SettingsIcon className="size-4" aria-hidden="true" />Update actual balance and money set aside
                    </Link>
                  </div>
                    </PopoverContent>
                  </Popover>
                </span>
                <span className="font-medium tabular-nums"><SignedAmount sign="auto" amount={r.liveBalance} /></span>
              </div>
            }
          />
          </div>
        </section>
      ) : null}
    </>
  );
}

/** True when the amount tile and the donut column are drawn; the page widens its other tiles when they are not. */
export function hasSafeToSpendHero(r: Parameters<typeof SafeToSpendCardBody>[0]["result"]): boolean {
  return r !== null;
}

/** Grid items for the home page's bento: hero tile, the stats it is given, the calculation donut. States without a hero take a full row, then the stats. */
export function SafeToSpendCard(props: Parameters<typeof SafeToSpendCardBody>[0]) {
  const hasHero = hasSafeToSpendHero(props.result);
  if (hasHero) return <SafeToSpendCardBody {...props} />;
  const { stats, ...rest } = props;
  return <><div className="@container col-span-2 lg:col-span-12"><SafeToSpendCardBody {...rest} /></div>{stats}</>;
}
