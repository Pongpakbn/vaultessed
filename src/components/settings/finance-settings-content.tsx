"use client";

// Financial settings page (/settings/finance) — the manual inputs of
// safe-to-spend. The breakdown is computed by the shared pure function
// @/lib/finance/safe-to-spend (never inline in a component), using the
// user's real bills and transactions. Explicit balance reconciliation uses
// the date and time the user checked their accounts; preference writes
// preserve that anchor.

import { BalanceSourceSection } from "@/components/settings/balance-source-section";
import { CardsIcon, DatabaseIcon } from "@pongpakbn/icons";
import { ErrorState } from "@pongpakbn/ui";
import { SignedAmount, type AmountSign } from "@/components/shared/signed-amount";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import Link from "next/link";

import { SettingsSection } from "@/components/settings/settings-section";
import { DatePicker } from "@/components/shared/date-picker";
import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import { TimeField } from "@/components/shared/time-field";
import { Field, AmountInput } from "@pongpakbn/ui";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { SegmentedControl } from "@/components/shared/segmented-control";
import {
  loadFinanceSnapshot,
  type FinanceSnapshot,
} from "@/lib/data/dashboard-core";
import {
  isFinancialSettingsError,
  upsertFinancialSettings,
  updateFinancialPreferences,
  updateActualBalance,
} from "@/lib/data/financial-settings";
import { UnclearEntriesHint } from "@/components/shared/unclear-entries-hint";
import { StatementDayHint } from "@/components/shared/statement-day-hint";
import { cardStatementDays, creditCardIds } from "@/lib/account-kinds";
import { toBangkokISODate } from "@/lib/finance-calc";
import { currentPaydayCycle, formatCycleRangeLabel, getPaydayCycleRange } from "@/lib/payday-cycle";
import { calculateSafeToSpend } from "@/lib/finance/safe-to-spend";
import { formatCurrency, formatDate } from "@/lib/format";
import { notify } from "@/lib/notify";
import {
  describeError,
} from "@/lib/supabase/client";
import { useAuth } from "@/components/providers/auth-provider";

const DAY_OPTIONS = Array.from({ length: 31 }, (_, index) => ({
  value: String(index + 1),
  label: String(index + 1),
}));

type FormErrors = {
  currentBalance?: string;
  safetyBuffer?: string;
  plannedSavings?: string;
  incomeDay?: string;
  nextIncomeDate?: string;
  nextIncomeAmount?: string;
};

type Loaded = Pick<
  FinanceSnapshot,
  "financialSettings" | "safeToSpend" | "bills" | "expenses" | "incomes" | "installmentDues" | "accountsTotal" | "accounts" | "transfers"
>;

const roundBaht = (amount: number) => Math.round(amount * 100) / 100;

/** Monthly payday (moves on by itself) or a one-off date. */
type IncomeMode = "monthly" | "once";

function settingsErrorMessage(error: unknown): string {
  if (isFinancialSettingsError(error)) {
    if (error.kind === "not_authenticated") {
      return "Please sign in first";
    }
    return error.message;
  }
  return describeError(error);
}

export function FinanceSettingsContent() {
  const { authConfigured } = useAuth();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<FormErrors>({});

  const [currentBalance, setCurrentBalance] = useState("");
  const [actualBalance, setActualBalance] = useState("");
  const [savingBalance, setSavingBalance] = useState(false);
  const writeLock = useRef(false);
  const [balanceDate, setBalanceDate] = useState(() => toBangkokISODate(new Date()));
  const [balanceTime, setBalanceTime] = useState(() => new Date(Date.now() + 7 * 3600000).toISOString().slice(11, 19));
  const [safetyBuffer, setSafetyBuffer] = useState("");
  const [plannedSavings, setPlannedSavings] = useState("");
  const [incomeMode, setIncomeMode] = useState<IncomeMode>("monthly");
  const [incomeDay, setIncomeDay] = useState("");
  const [nextIncomeDate, setNextIncomeDate] = useState("");
  const [nextIncomeAmount, setNextIncomeAmount] = useState("");
  // The cycle the typed payday gives for today, so the effect of the setting is visible before saving.
  const cyclePreview = (() => {
    const day = Number(incomeDay);
    if (incomeMode !== "monthly" || !Number.isInteger(day) || day < 2 || day > 31) return null;
    const { year, month } = currentPaydayCycle(toBangkokISODate(new Date()), day);
    return formatCycleRangeLabel(getPaydayCycleRange(year, month, day));
  })();
  const balanceAsOf = balanceDate && balanceTime ? `${balanceDate}T${balanceTime}+07:00` : "";
  const balanceTimeFields = <div className="grid gap-3 sm:grid-cols-2">
    <Field label="Date checked" id="balance-date"><DatePicker id="balance-date" value={balanceDate} onChange={setBalanceDate} /></Field>
    <Field label="Time checked" id="balance-time" required><TimeField id="balance-time" value={balanceTime} onChange={setBalanceTime} required /></Field>
    <Button type="button" variant="outline" onClick={() => { const now = new Date(); setBalanceDate(toBangkokISODate(now)); setBalanceTime(new Date(now.getTime() + 7 * 3600000).toISOString().slice(11, 19)); }}>Use current date and time</Button>
    <p className="text-xs text-text-secondary sm:col-span-2">Use Thailand time at the moment you checked your balance. Entries after this time adjust the balance you entered</p>
  </div>;

  // Load the user's settings + bills once (mock mode without env never
  // reaches this page behind the proxy, but stays honest if it does).
  useEffect(() => {
    if (!authConfigured) return;
    let cancelled = false;
    const now = new Date();
    loadFinanceSnapshot(`${toBangkokISODate(now).slice(0, 7)}-01`, now)
      .then((snapshot) => {
        if (cancelled) return;
        setLoaded(snapshot); setLoadError(null);
        const settings = snapshot.financialSettings;
        if (settings) {
          setCurrentBalance(
            // Unclear expenses are put back: once this is saved as the balance they are taken off it again.
            String(roundBaht(snapshot.safeToSpend ? snapshot.safeToSpend.liveBalance + (snapshot.safeToSpend.unclearExpenses ?? 0) : settings.currentBalance))
          );
          setSafetyBuffer(String(settings.safetyBuffer));
          setPlannedSavings(settings.plannedSavings ? String(settings.plannedSavings) : "");
          setIncomeMode(
            settings.incomeDay == null && settings.nextIncomeDate ? "once" : "monthly"
          );
          setIncomeDay(settings.incomeDay != null ? String(settings.incomeDay) : "");
          setNextIncomeDate(settings.nextIncomeDate ?? "");
          setNextIncomeAmount(
            settings.nextIncomeAmount != null
              ? String(settings.nextIncomeAmount)
              : ""
          );
        }
      })
      .catch((error) => {
        if (!cancelled) setLoadError(settingsErrorMessage(error));
      });
    return () => {
      cancelled = true;
    };
  }, [authConfigured, loadAttempt]);

  /** What the dashboard will show right after saving: the typed
   *  balance restated as of now. */
  const preview = useMemo(() => {
    if (!loaded) return null;
    const balance = Number(currentBalance);
    const buffer = Number(safetyBuffer);
    const savings = Number(plannedSavings);
    const incomeAmount = nextIncomeAmount.trim() ? Number(nextIncomeAmount) : null;
    const day = Number(incomeDay);
    const validDay =
      incomeMode === "monthly" && Number.isInteger(day) && day >= 1 && day <= 31;
    const now = new Date();
    if (!Number.isFinite(balance) || !Number.isFinite(buffer) || (!loaded.financialSettings && (!balanceAsOf || !Number.isFinite(Date.parse(balanceAsOf)) || Date.parse(balanceAsOf) > now.getTime()))) return null;
    // Same inputs as the dashboard: with the accounts source the balance is the accounts' total, not the typed number.
    const total = loaded.financialSettings?.balanceSource === "accounts" ? loaded.accountsTotal : null;
    return calculateSafeToSpend({
      ...(total?.status === "ready" ? { accountsBalance: { liveBalance: total.total, unplaced: total.ambiguous } } : {}),
      currentBalance: loaded.financialSettings?.currentBalance ?? balance,
      balanceAsOf: loaded.financialSettings?.balanceAsOf ?? (balanceAsOf || now.toISOString()),
      safetyBuffer: Number.isNaN(buffer) ? 0 : buffer,
      plannedSavings: Number.isNaN(savings) ? 0 : savings,
      incomeDay: validDay ? day : null,
      nextIncomeDate: incomeMode === "once" ? nextIncomeDate || null : null,
      nextIncomeAmount:
        incomeAmount != null && !Number.isNaN(incomeAmount) ? incomeAmount : null,
      bills: loaded.bills,
      installments: loaded.installmentDues,
      cardAccountIds: creditCardIds(loaded.accounts),
      cardStatementDays: cardStatementDays(loaded.accounts),
      expenses: loaded.expenses,
      incomes: loaded.incomes,
      now,
    });
  }, [loaded, currentBalance, safetyBuffer, plannedSavings, incomeMode, incomeDay, nextIncomeDate, nextIncomeAmount, balanceAsOf]);

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (writeLock.current) return;

    const balance = Number(currentBalance);
    const buffer = Number(safetyBuffer);
    const savings = plannedSavings.trim() ? Number(plannedSavings) : 0;
    const incomeAmount = nextIncomeAmount.trim()
      ? Number(nextIncomeAmount)
      : null;
    const day = incomeDay.trim() ? Number(incomeDay) : null;

    const nextErrors: FormErrors = {};
    if (!loaded?.financialSettings && (!currentBalance.trim() || Number.isNaN(balance))) {
      nextErrors.currentBalance = "Enter your current balance as a number";
    }
    if (!safetyBuffer.trim() || Number.isNaN(buffer) || buffer < 0) {
      nextErrors.safetyBuffer = "Enter the minimum reserve as a number, 0 or more";
    }
    if (Number.isNaN(savings) || savings < 0) {
      nextErrors.plannedSavings = "Planned savings must be a number, 0 or more (or leave it empty)";
    }
    if (
      incomeMode === "monthly" &&
      day != null &&
      (!Number.isInteger(day) || day < 1 || day > 31)
    ) {
      nextErrors.incomeDay = "The day must be a number from 1 to 31";
    }
    if (
      incomeMode === "once" &&
      nextIncomeDate &&
      !/^\d{4}-\d{2}-\d{2}$/.test(nextIncomeDate)
    ) {
      nextErrors.nextIncomeDate = "The date format is not valid";
    }
    if (
      incomeAmount != null &&
      (Number.isNaN(incomeAmount) || incomeAmount <= 0)
    ) {
      nextErrors.nextIncomeAmount = "The next income must be above 0 (or leave it empty)";
    }
    if (incomeAmount != null && incomeMode === "monthly" && day == null) {
      nextErrors.incomeDay = "Also enter the day you are paid each month";
    }
    if (incomeAmount != null && incomeMode === "once" && !nextIncomeDate) {
      nextErrors.nextIncomeDate = "Also enter the date of your next income";
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    writeLock.current = true;
    setSaving(true);
    try {
      const preferences = {
        safetyBuffer: buffer,
        plannedSavings: savings,
        incomeDay: incomeMode === "monthly" ? day : null,
        nextIncomeDate: incomeMode === "once" ? nextIncomeDate || null : null,
        nextIncomeAmount: incomeAmount,
      };
      const settings = loaded?.financialSettings
        ? await updateFinancialPreferences(preferences)
        : await upsertFinancialSettings({ ...preferences, currentBalance: balance, balanceAsOf });
      setLoaded((prev) => (prev ? { ...prev, financialSettings: settings } : prev));
      notify.success("Finances saved");
    } catch (error) {
      notify.error(settingsErrorMessage(error));
    } finally {
      writeLock.current = false;
      setSaving(false);
    }
  }

  async function handleBalanceSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (writeLock.current || !actualBalance.trim()) return;
    writeLock.current = true;
    setSavingBalance(true);
    try {
      const settings = await updateActualBalance(Number(actualBalance), balanceAsOf);
      setLoaded(prev => prev ? { ...prev, financialSettings: settings } : prev);
      setActualBalance("");
      notify.success("Actual balance updated");
      try {
        const now = new Date();
        setLoaded(await loadFinanceSnapshot(`${toBangkokISODate(now).slice(0, 7)}-01`, now));
      } catch { notify.info("Balance saved, but the overview could not be reloaded. Please refresh the page"); }
    } catch (error) { notify.error(settingsErrorMessage(error)); }
    finally { writeLock.current = false; setSavingBalance(false); }
  }

  // Inside the app the shell's demo banner already gives the warning; a second amber box said it again. Say only
  // what this page cannot do yet, as a neutral empty state. (Auth pages, which have no banner, keep DatabaseUnavailable.)
  if (!authConfigured) return <EmptyState size="sm" icon={<DatabaseIcon className="size-6" aria-hidden="true" />} title="You can set up your finances once you sign in" description="Demo mode cannot save an actual balance, payday cycle or reserve. You can still try the other pages with sample data" />;
  if (loadError) {
    return (
      <ErrorState
        live
        title="Could not load the data"
        description={loadError}
        onRetry={() => { setLoadError(null); setLoadAttempt(value => value + 1); }}
        retryLabel="Load again"
      />
    );
  }

  if (loaded === null) {
    return (
      <div className="space-y-3 py-4">
        <Skeleton className="mx-auto h-6 w-48" />
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-full" />
        <p className="text-center text-sm text-text-secondary">
          Loading settings…
        </p>
      </div>
    );
  }

  return (
    <>
      {/* The three manual-entry steps only apply while the balance is typed in; with accounts it comes from the accounts page. */}
      {loaded.financialSettings?.balanceSource !== "accounts" ? <ol className="flex flex-wrap gap-3 text-sm text-text-secondary" aria-label="Steps to set your balance"><li>1. Enter the total of all accounts and cash</li><li>2. Enter when you checked it</li><li>3. Check entries with no known time</li></ol> : null}
      {loaded.financialSettings ? <BalanceSourceSection ledger={loaded} source={loaded.financialSettings.balanceSource ?? "manual"} manualBalance={loaded.financialSettings.balanceSource === "accounts" ? null : loaded.safeToSpend?.liveBalance ?? null} onChanged={() => setLoadAttempt(n => n + 1)} /> : null}
      {loaded.financialSettings && loaded.financialSettings.balanceSource !== "accounts" ? <SettingsSection title="Update actual balance" description="Add up the accounts and cash you want to track, then enter when you checked them. Saving this changes the starting point for your balance">
        <form onSubmit={handleBalanceSave} className="space-y-3">
          <fieldset disabled={savingBalance || saving} className="space-y-3">
          <p className="text-sm text-text-secondary">Previous reference balance {formatCurrency(loaded.financialSettings.currentBalance)} on {new Date(loaded.financialSettings.balanceAsOf).toLocaleString("en-GB", { timeZone: "Asia/Bangkok" })}</p>
          <Field label="Total checked" id="actual-balance" required>
            <AmountInput allowNegative value={actualBalance} onValueChange={({ value }) => setActualBalance(value)} placeholder="Enter the balance you checked" />
          </Field>
          {balanceTimeFields}
          <Button type="submit" variant="outline" disabled={savingBalance || saving || !actualBalance.trim()}>{savingBalance ? "Saving…" : "Update actual balance"}</Button>
          </fieldset>
        </form>
      </SettingsSection> : null}
      {loaded.financialSettings?.balanceSource === "accounts" ? <SettingsSection title="Actual balance" description="Your balance now comes from your accounts"><p className="text-sm text-text-secondary">Edit opening balances and transfers on the <Link href="/wallet?view=manage" className="text-text-link underline">accounts page</Link>. The balance you entered before is kept in case you switch back to it</p></SettingsSection> : null}
      <SettingsSection
        title="Your finances"
        description={
          loaded.financialSettings
            ? "Edit and save. Safe to spend on the dashboard updates to match"
            : "Not set up yet. Fill in the basics to get started"
        }
      >
        <form onSubmit={handleSave} className="space-y-4" noValidate>
          <fieldset disabled={saving || savingBalance} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {!loaded.financialSettings ? <div className="space-y-4">
              <Field label="Current balance" id="current-balance" required error={errors.currentBalance} hint="Add up all the accounts and cash you want to track, then enter when you checked them below">
                <AmountInput allowNegative value={currentBalance} onValueChange={({ value }) => setCurrentBalance(value)} placeholder="0.00" />
              </Field>
              {balanceTimeFields}
            </div> : null}

            <Field label="Minimum reserve" id="safety-buffer" required error={errors.safetyBuffer}>
              <AmountInput value={safetyBuffer} onValueChange={({ value }) => setSafetyBuffer(value)} placeholder="0.00" />
            </Field>

            <Field label="Planned savings" id="planned-savings" className="sm:col-span-2" error={errors.plannedSavings} hint="Money you want to keep until your next income. It is taken off safe to spend">
              <AmountInput value={plannedSavings} onValueChange={({ value }) => setPlannedSavings(value)} placeholder="0.00 (optional)" />
            </Field>

            <div className="flex items-center justify-between gap-2 sm:col-span-2">
              <span className="text-label-md">Payday cycle</span>
              <SegmentedControl<IncomeMode>
                label="Payday cycle"
                value={incomeMode}
                onChange={setIncomeMode}
                options={[["monthly", "All months"], ["once", "Enter a day"]]}
              />
            </div>

            <Field
              label={incomeMode === "monthly" ? "Paid every month on day" : "Next income date"}
              id={incomeMode === "monthly" ? "income-day" : "next-income-date"}
              error={incomeMode === "monthly" ? errors.incomeDay : errors.nextIncomeDate}
              hint={incomeMode === "monthly" ? (
                preview?.nextIncomeDate
                      ? `Next on ${formatDate(preview.nextIncomeDate)} · Income counts as received only when salary entries reach the full amount within 7 days before or after payday`
                      : "Moves to the next month by itself, so there is nothing to update"
              ) : undefined}
            >
              {incomeMode === "monthly" ? (
                  <Select
                    value={incomeDay === "" ? null : incomeDay}
                    onValueChange={(value) => setIncomeDay(value === null ? "" : String(value))}
                    items={DAY_OPTIONS}
                  >
                    <SelectTrigger
                      id="income-day"
                      className="w-full"
                    >
                      <SelectValue placeholder="Choose date" />
                    </SelectTrigger>
                    <SelectContent>
                      {DAY_OPTIONS.map((option) => (
                        <SelectItem key={option.value} value={option.value}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
              ) : (
                  <DatePicker
                    id="next-income-date"
                    value={nextIncomeDate}
                    onChange={setNextIncomeDate}
                  />
              )}
            </Field>

            <p className="text-xs text-text-secondary sm:col-span-2" role="status">
              {cyclePreview
                ? `Payday starts your financial cycle everywhere. The current cycle is ${cyclePreview}, used on the home page, calendar, budgets and reports`
                : "Without a monthly payday, every page uses calendar months (the 1st to the last day)"}
            </p>

            <Field label="Next income amount" id="next-income-amount" error={errors.nextIncomeAmount}>
              <AmountInput value={nextIncomeAmount} onValueChange={({ value }) => setNextIncomeAmount(value)} placeholder="0.00 (optional)" />
            </Field>
          </div>

          <div className="flex justify-end">
            <Button type="submit" disabled={saving || savingBalance}>
              {saving ? "Saving…" : "Save"}
            </Button>
          </div>
          </fieldset>
        </form>
      </SettingsSection>

      {/* Breakdown — from the shared pure function */}
      <section
        aria-labelledby="safe-to-spend-breakdown-title"
        className="space-y-4 rounded-container-sm bg-background-subtle/50 p-4"
      >
        <div>
          <h3 id="safe-to-spend-breakdown-title" className="text-label-md">
            Result
          </h3>
          <p className="mt-1 text-sm text-text-secondary">
            Formula: current balance − upcoming or overdue bills and installments − reserve − planned savings · An estimate, not your actual bank balance
          </p>
        </div>
        {preview ? (
          <div className="space-y-2">
            <UnclearEntriesHint result={preview} className="block text-sm text-feedback-warning-foreground" />
            <Row label="Estimated balance" amount={preview.liveBalance} />
            <Row label="Set aside for bills, reserve and savings" amount={preview.upcomingBills + preview.safetyBuffer + preview.plannedSavings} />
            <Row
              label="Bills/installments until next payday or month end"
              amount={preview.upcomingBills}
              sign="-"
              tone="text-feedback-danger-foreground"
            />
            <Row
              label="Minimum reserve"
              amount={preview.safetyBuffer}
              sign="-"
              tone="text-feedback-danger-foreground"
            />
            {preview.plannedSavings > 0 ? (
              <Row
                label="Planned savings"
                amount={preview.plannedSavings}
                sign="-"
                tone="text-feedback-danger-foreground"
              />
            ) : null}
            <div className="mt-2 flex items-center justify-between border-t pt-2">
              <span className="font-medium">Safe to spend</span>
              <span
                className={`text-heading-sm tabular-nums ${
                  preview.safeToSpend < 0 ? "text-feedback-danger-foreground" : ""
                }`}
              >
                {formatCurrency(preview.safeToSpend)}
              </span>
            </div>
            <StatementDayHint cardIds={preview.cardsNeedingStatementDay} accounts={loaded?.accounts} className="block text-sm text-text-secondary" />
            {preview.expectedIncome > 0 ? <p className="text-sm text-text-secondary">Forecast after income arrives {formatCurrency(preview.projectedAfterIncome ?? preview.safeToSpend + preview.expectedIncome)} · Expected income is not included in safe to spend yet</p> : null}
            {preview.safeToSpend < 0 ? (
              <p className="text-sm text-feedback-danger-foreground">
                Below zero because bills due plus the reserve and savings are more than what you have now:{" "}
                <Link
                  href="/expenses"
                  className="underline"
                >
                  review your expenses
                </Link>{" "}
                or edit the form
              </p>
            ) : null}
          </div>
        ) : (
          <EmptyState
            size="sm"
            icon={<CardsIcon className="size-6 text-text-secondary" aria-hidden="true" />}
            title="Fill in the form to see the result"
            description="Safe to spend will appear here and on the dashboard"
          />
        )}
      </section>
      <Link href="/wallet?view=manage" className="inline-flex min-h-11 items-center text-sm text-text-brand underline">Manage accounts and link transfers</Link>
    </>
  );
}

function Row({
  label,
  amount,
  sign = "auto",
  tone = "",
}: {
  label: string;
  amount: number;
  sign?: AmountSign;
  tone?: string;
}) {
  return (
    <div className="flex items-center justify-between text-sm">
      <span className="text-text-secondary">{label}</span>
      <span className={`shrink-0 font-medium whitespace-nowrap tabular-nums ${tone}`}>
        <SignedAmount sign={sign} amount={amount} />
      </span>
    </div>
  );
}
