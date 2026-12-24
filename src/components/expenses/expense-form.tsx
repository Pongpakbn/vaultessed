"use client";

// Add/edit expense dialog with basic validation:
// amount must be > 0 and the date is required; everything else is optional
// or has a sensible default.

import { formatCurrency, formatCategory } from "@/lib/format";
import { findLikelyDuplicates } from "@/lib/entry-duplicates";
import { expenseCategory } from "@/lib/transaction-analysis";
import { useEffect, useRef, useState, type FormEvent } from "react";

import { Alert, AmountInput, Disclosure, Field } from "@pongpakbn/ui";
import { useConfirmedAction } from "@/hooks/use-confirmed-action";
import { DatePicker } from "@/components/shared/date-picker";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogForm,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { TimeField } from "@/components/shared/time-field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  CATEGORIES,
  MAX_MERCHANT_LENGTH,
  MAX_NOTE_LENGTH,
  MAX_TRANSACTION_AMOUNT,
  PAYMENT_METHODS,
} from "@/lib/constants";
import { toBangkokISODate } from "@/lib/finance-calc";
import { getStatusLabel } from "@/lib/format";
import { AccountSelect } from "@/components/shared/account-select";
import { BalanceQuestion } from "@/components/shared/balance-question";
import { needsBalanceAnswer, savedBalanceAnswer, type BalanceAnswer } from "@/lib/balance-question";
import { useTypedBalance } from "@/hooks/use-typed-balance";
import { useEntryAccountChoice } from "@/hooks/use-entry-account-choice";
import { paymentMethodForKind } from "@/lib/account-kinds";
import type { Expense, ExpenseInput, ExpenseStatus } from "@/types/finance";
import { storedLabel } from "@/lib/stored-labels";

const STATUS_OPTIONS: ExpenseStatus[] = ["pending", "confirmed", "cancelled"];

type FormErrors = {
  amount?: string;
  expenseDate?: string;
  category?: string;
};

export function ExpenseForm({
  open,
  onOpenChange,
  panel = false,
  onDirtyChange,
  expense,
  onSubmit,
  knownExpenses = [],
  cashOnly,
  defaultDate,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Draw just the form (no dialog, no title), for placing it inside another surface such as a drawer tab. */
  panel?: boolean;
  /** Whether the fields differ from when the form opened; lets a host ask before discarding them. */
  onDirtyChange?: (dirty: boolean) => void;
  /** When set, the form edits this expense; otherwise it creates a new one. */
  expense: Expense | null;
  /** Rows already loaded on the page; a same-date, same-amount match shows a warning (never blocks saving). */
  knownExpenses?: Expense[];
  /** New entries are typed for cash only (bank rows come from statements): bank accounts are not offered. Default: on for a new entry, off when editing. */
  cashOnly?: boolean;
  /** Date a new entry starts on (YYYY-MM-DD), e.g. the day picked on the calendar. Default: today. */
  defaultDate?: string;
  /** May be async (database write) — the dialog closes only on success. */
  onSubmit: (values: ExpenseInput) => void | Promise<void>;
}) {
  const [amount, setAmount] = useState(expense ? String(expense.amount) : "");
  const [expenseDate, setExpenseDate] = useState(
    expense?.expenseDate ?? defaultDate ?? toBangkokISODate(new Date())
  );
  const [merchantName, setMerchantName] = useState(expense?.merchantName ?? "");
  // Edit starts from the category the list shows (a saved analysis can override the base column), so the form never disagrees with the row.
  // No preselected category (it was food, so an unchanged form filed everything as food): the field is required.
  const [category, setCategory] = useState(expense ? expenseCategory(expense) : "");
  const cash = cashOnly ?? !expense;
  const [paymentMethod, setPaymentMethod] = useState(
    expense?.paymentMethod ?? (cash ? paymentMethodForKind("cash") : null) ?? "none"
  );
  const [status, setStatus] = useState<ExpenseStatus>(
    expense?.status ?? "confirmed"
  );
  const [note, setNote] = useState(expense?.note ?? "");
  const [time, setTime] = useState(() => expense?.occurredAt ? new Date(Date.parse(expense.occurredAt) + 7 * 3600000).toISOString().slice(11, 19) : "");
  const currentAccountId = expense?.analysis?.accountId ?? "";
  const { accounts, accountId, choice: accountChoice, choose: chooseAccount, showSelect: showAccountSelect, accountIdForSave } = useEntryAccountChoice({ cashOnly: cash, editing: !!expense, currentAccountId });
  const [errors, setErrors] = useState<FormErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const submitLock = useRef(false);
  const [saveError, setSaveError] = useState("");
  const confirmation = useConfirmedAction();
  const settings = useTypedBalance();
  // An entry of the day the balance was checked, without a time, may already be in it: only the user knows.
  const asksBalance = status !== "cancelled" && needsBalanceAnswer({ date: expenseDate, time }, settings);
  const savedAnswer = savedBalanceAnswer(expense?.analysis, settings);
  const [balanceAnswer, setBalanceAnswer] = useState<BalanceAnswer | null>(null);
  const draft = JSON.stringify({ amount, expenseDate, merchantName, category, paymentMethod, status, note, time, accountChoice, balanceAnswer });
  const [initialDraft] = useState(draft);
  const dirty = draft !== initialDraft;
  useEffect(() => { onDirtyChange?.(dirty); }, [dirty, onDirtyChange]);
  function changeOpen(next: boolean) {
    if (submitLock.current || confirmation.busy) return;
    if (!next && draft !== initialDraft) {
      confirmation.request({ title: "Discard unsaved changes?", description: "What you entered in this form will not be saved", confirmLabel: "Discard", destructive: true, action: () => onOpenChange(false) });
    } else onOpenChange(next);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitLock.current) return;
    setSaveError("");

    const amountNumber = Number(amount);
    const nextErrors: FormErrors = {};
    if (!amount.trim() || Number.isNaN(amountNumber) || amountNumber <= 0) {
      nextErrors.amount = "Enter an amount above 0";
    } else if (amountNumber > MAX_TRANSACTION_AMOUNT) {
      nextErrors.amount = "The amount is too high (up to 10,000,000 baht)";
    } else if (Math.round(amountNumber * 100) / 100 !== amountNumber) {
      nextErrors.amount = "Use up to 2 decimal places";
    }
    if (!expenseDate) {
      nextErrors.expenseDate = "Choose a date";
    }
    if (!category) {
      nextErrors.category = "Choose a category";
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      const fieldId = nextErrors.amount ? "expense-amount" : nextErrors.expenseDate ? "expense-date" : "expense-category";
      requestAnimationFrame(() => {
        const field = document.getElementById(fieldId);
        field?.focus();
        field?.scrollIntoView({ block: "nearest" });
      });
      return;
    }

    submitLock.current = true;
    setSubmitting(true);
    try {
    const savedAccountId = await accountIdForSave();
    const values: ExpenseInput = {
        amount: amountNumber,
        merchantName: merchantName.trim() || null,
        expenseDate,
        occurredAt: time ? new Date(`${expenseDate}T${time}+07:00`).toISOString() : null,
        category,
        paymentMethod: paymentMethod === "none" ? null : paymentMethod,
        // The recording channel is a fact, not a choice: new rows from
        // the web are "web", edits keep where the row came from.
        source: expense?.source ?? "web",
        status,
        note: note.trim() || null,
        // Create tags the new row; edit sends the account only when it changed.
        ...(expense ? (savedAccountId !== currentAccountId ? { accountId: savedAccountId || null } : {}) : savedAccountId ? { accountId: savedAccountId } : {}),
        ...(asksBalance && balanceAnswer && balanceAnswer !== savedAnswer ? { balanceTreatment: balanceAnswer } : {}),
    };
      await onSubmit(values);
      onOpenChange(false);
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "Could not save. Please try again");
    } finally {
      submitLock.current = false;
      setSubmitting(false);
    }
  }

  const duplicates = findLikelyDuplicates(knownExpenses, { amount: Number(amount), expenseDate }, expense?.id);
  const saveErrorMessage = saveError ? <Alert tone="danger" title={saveError} /> : null;
  const fields = (
    <>
      {saveErrorMessage}
      <p role="alert" aria-atomic="true" className="sr-only">
        {Object.values(errors).length > 0
          ? `Check these fields: ${Object.values(errors).join(" · ")}`
          : ""}
      </p>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Amount (baht)" id="expense-amount" required error={errors.amount}>
          <AmountInput
            value={amount}
            onValueChange={({ value }) => setAmount(value)}
            placeholder="0.00"
          />
        </Field>

        <Field label="Date" id="expense-date" required error={errors.expenseDate}>
          <DatePicker id="expense-date" value={expenseDate} onChange={setExpenseDate} />
        </Field>

        {duplicates.length ? <Alert tone="warning" className="sm:col-span-2" role="status" title={`You already have an expense of ${formatCurrency(Number(amount))} on this day (${duplicates[0].merchantName ?? formatCategory(duplicates[0].category)}${duplicates.length > 1 ? ` and ${duplicates.length - 1} more` : ""}). If this is a different one, go ahead and save`} /> : null}

        {asksBalance && settings ? <BalanceQuestion className="sm:col-span-2" balance={settings.currentBalance} balanceAsOf={settings.balanceAsOf} value={balanceAnswer ?? savedAnswer} onChange={setBalanceAnswer} /> : null}

        <Field label="Merchant / payee" id="expense-merchant" className="sm:col-span-2">
          <Input
            value={merchantName}
            onChange={(event) => setMerchantName(event.target.value)}
            maxLength={MAX_MERCHANT_LENGTH}
            placeholder="e.g. 7-Eleven"
          />
        </Field>

        <Field label="Category" id="expense-category" required error={errors.category} className={!showAccountSelect ? "sm:col-span-2" : undefined}>
          <Select
            value={category || null}
            onValueChange={(value) => { setCategory(String(value)); setErrors(prev => ({ ...prev, category: undefined })); }}
            items={CATEGORIES.map((c) => ({ value: c, label: storedLabel(c) }))}
          >
            <SelectTrigger id="expense-category" className="w-full" aria-invalid={!!errors.category}>
              <SelectValue placeholder="Choose a category" />
            </SelectTrigger>
            <SelectContent>
              {CATEGORIES.map((c) => (
                <SelectItem key={c} value={c}>
                  {storedLabel(c)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>

        {showAccountSelect ? <AccountSelect id="expense-account" controlClassName="w-full" accounts={accounts} value={accountId}
          onChange={id => { chooseAccount(id); const implied = paymentMethodForKind(accounts.find(a => a.id === id)?.kind); if (implied && paymentMethod === "none") setPaymentMethod(implied); }} /> : null}
      </div>
      <Disclosure
        summary="More details"
        defaultOpen={!!expense && (!!expense.occurredAt || !!expense.paymentMethod || !!expense.note || expense.status !== "confirmed")}
      >
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field
            label="Time of the transaction (if known)"
            id="expense-time"
            className="sm:col-span-2"
            hint="Set the actual time, or leave it empty if unknown. It is used to tell if the entry is already in your actual balance"
          >
            <TimeField id="expense-time" value={time} onChange={setTime} />
          </Field>

          {/* A new cash entry is paid in cash and already happened, so these two are not asked. */}
          {cash && !expense ? null : <>
          <Field label="Payment method" id="expense-payment">
            <Select
              value={paymentMethod}
              onValueChange={(value) => setPaymentMethod(String(value))}
              items={[
                { value: "none", label: "Not specified" },
                ...PAYMENT_METHODS.map((m) => ({ value: m, label: storedLabel(m) })),
              ]}
            >
              <SelectTrigger id="expense-payment" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Not specified</SelectItem>
                {PAYMENT_METHODS.map((m) => (
                  <SelectItem key={m} value={m}>
                    {storedLabel(m)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>

          <Field label="Status" id="expense-status">
            <Select
              value={status}
              onValueChange={(value) => setStatus(value as ExpenseStatus)}
              items={STATUS_OPTIONS.map((s) => ({ value: s, label: getStatusLabel(s) }))}
            >
              <SelectTrigger id="expense-status" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {STATUS_OPTIONS.map((s) => (
                  <SelectItem key={s} value={s}>
                    {getStatusLabel(s)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>

          </>}

          <Field label="Note" id="expense-note" className="sm:col-span-2">
            <Textarea
              rows={2}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              maxLength={MAX_NOTE_LENGTH}
              placeholder="More details (optional)"
            />
          </Field>
        </div>
      </Disclosure>
    </>
  );
  const footer = (
          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              onClick={() => changeOpen(false)}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting
                ? "Saving…"
                : expense
                  ? "Save changes"
                  : cash ? "Add cash expense" : "Add expense"}
            </Button>
          </DialogFooter>
  );
  // The drawer tab (panel) is plain: no dialog around it, so no pinned footer, just the fields then the buttons.
  const formElement = panel ? (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      <fieldset disabled={submitting} className="space-y-4">
        {fields}
        {footer}
      </fieldset>
    </form>
  ) : (
    <DialogForm onSubmit={handleSubmit} noValidate disabled={submitting} footer={footer}>
      {fields}
    </DialogForm>
  );
  if (panel) return <>{formElement}{confirmation.confirmation}</>;

  return (
    <>
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogContent className="sm:max-w-lg" showCloseButton={!submitting}>
        <DialogHeader>
          <DialogTitle>{expense ? "Edit expense" : cash ? "Add cash expense" : "Add expense"}</DialogTitle>
          <DialogDescription>
            {expense
              ? "Edit the expense, then save"
              : cash ? "An expense paid in cash. Bank entries come from statements" : "Enter the details of the new expense"}
          </DialogDescription>
        </DialogHeader>

        {formElement}
      </DialogContent>
    </Dialog>
    {confirmation.confirmation}
    </>
  );
}
