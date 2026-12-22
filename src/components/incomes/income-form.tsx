"use client";

// Add/edit income dialog with basic validation: amount must be > 0,
// date and type are required. The recording channel (source) is set
// by the data layer, not by this form.

import { incomeCategory } from "@/lib/transaction-analysis";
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
import { TimeField } from "@/components/shared/time-field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { INCOME_TYPES, MAX_TRANSACTION_AMOUNT } from "@/lib/constants";
import { toBangkokISODate } from "@/lib/finance-calc";
import { AccountSelect } from "@/components/shared/account-select";
import { useEntryAccountChoice } from "@/hooks/use-entry-account-choice";
import type { Income, IncomeInput } from "@/types/finance";
import { storedLabel } from "@/lib/stored-labels";

type FormErrors = {
  amount?: string;
  incomeDate?: string;
  incomeType?: string;
};

export function IncomeForm({
  open,
  onOpenChange,
  panel = false,
  onDirtyChange,
  income,
  onSubmit,
  cashOnly,
  defaultDate,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Draw just the form (no dialog, no title), for placing it inside another surface such as a drawer tab. */
  panel?: boolean;
  /** Whether the fields differ from when the form opened; lets a host ask before discarding them. */
  onDirtyChange?: (dirty: boolean) => void;
  /** When set, the form edits this income; otherwise it creates a new one. */
  income: Income | null;
  /** New entries are typed for cash only (bank rows come from statements): bank accounts are not offered. Default: on for a new entry, off when editing. */
  cashOnly?: boolean;
  /** Date a new entry starts on (YYYY-MM-DD), e.g. the day picked on the calendar. Default: today. */
  defaultDate?: string;
  /** May be async (database write) — the dialog closes only on success. */
  onSubmit: (values: IncomeInput) => void | Promise<void>;
}) {
  const [amount, setAmount] = useState(income ? String(income.amount) : "");
  const [incomeDate, setIncomeDate] = useState(
    income?.incomeDate ?? defaultDate ?? toBangkokISODate(new Date())
  );
  // No preselected type (it was salary, which feeds Safe-to-Spend): the field is required.
  const [incomeType, setIncomeType] = useState(income ? incomeCategory(income) : "");
  const [note, setNote] = useState(income?.note ?? "");
  const [time, setTime] = useState(() => income?.occurredAt ? new Date(Date.parse(income.occurredAt) + 7 * 3600000).toISOString().slice(11, 19) : "");
  const [errors, setErrors] = useState<FormErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const submitLock = useRef(false);
  const [saveError, setSaveError] = useState("");
  const confirmation = useConfirmedAction();
  const cash = cashOnly ?? !income;
  // "" = untouched (the row's own account when editing, else the default account), "none" = no account.
  const currentAccountId = income?.analysis?.accountId ?? "";
  const { accounts, accountId, choice: accountChoice, choose: chooseAccount, showSelect: showAccountSelect, accountIdForSave } = useEntryAccountChoice({ cashOnly: cash, editing: !!income, currentAccountId });
  const draft = JSON.stringify({ amount, incomeDate, incomeType, note, time, accountChoice });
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
    if (!incomeDate) {
      nextErrors.incomeDate = "Choose a date";
    }
    if (!incomeType) {
      nextErrors.incomeType = "Choose an income type";
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      requestAnimationFrame(() => {
        const field = document.getElementById(nextErrors.amount ? "income-amount" : nextErrors.incomeDate ? "income-date" : "income-type");
        field?.focus();
        field?.scrollIntoView({ block: "nearest" });
      });
      return;
    }

    submitLock.current = true;
    setSubmitting(true);
    try {
    const savedAccountId = await accountIdForSave();
    const values: IncomeInput = {
        amount: amountNumber,
        incomeDate,
        occurredAt: time ? new Date(`${incomeDate}T${time}+07:00`).toISOString() : null,
        incomeType,
        note: note.trim() || null,
        // Create tags the new row; edit sends the account only when it changed.
        ...(income ? (savedAccountId !== currentAccountId ? { accountId: savedAccountId || null } : {}) : savedAccountId ? { accountId: savedAccountId } : {}),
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

  const fields = (
    <>
      {saveError ? <Alert tone="danger" title={saveError} /> : null}
      <p role="alert" aria-atomic="true" className="sr-only">{Object.values(errors).join(" · ")}</p>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Amount (baht)" id="income-amount" required error={errors.amount}>
          <AmountInput value={amount} onValueChange={({ value }) => setAmount(value)} placeholder="0.00" />
        </Field>

        <Field label="Date" id="income-date" required error={errors.incomeDate}>
          <DatePicker id="income-date" value={incomeDate} onChange={setIncomeDate} />
        </Field>

        <Field label="Income type" id="income-type" required error={errors.incomeType} className={!showAccountSelect ? "sm:col-span-2" : undefined}>
          <Select
            value={incomeType || null}
            onValueChange={(value) => { setIncomeType(String(value)); setErrors(prev => ({ ...prev, incomeType: undefined })); }}
            items={INCOME_TYPES.map((t) => ({ value: t, label: storedLabel(t) }))}
          >
            <SelectTrigger id="income-type" className="w-full" aria-invalid={!!errors.incomeType}>
              <SelectValue placeholder="Choose an income type" />
            </SelectTrigger>
            <SelectContent>
              {INCOME_TYPES.map((t) => (
                <SelectItem key={t} value={t}>
                  {storedLabel(t)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>

        {showAccountSelect ? <AccountSelect id="income-account" controlClassName="w-full" accounts={accounts} value={accountId} onChange={chooseAccount} /> : null}
      </div>
      <Disclosure summary="More details" defaultOpen={!!income && (!!income.occurredAt || !!income.note)}>
        <div className="mt-4 space-y-4">
          <Field label="Note" id="income-note">
            <Textarea
              rows={2}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="e.g. company or client name, more details (optional)"
            />
          </Field>
          <Field
            label="Time of the transaction (if known)"
            id="income-time"
            hint="Set the actual time, or leave it empty if unknown. Do not use the time you are adding this entry"
          >
            <TimeField id="income-time" value={time} onChange={setTime} />
          </Field>
        </div>
      </Disclosure>
    </>
  );
  const footer = (
    <DialogFooter>
      <Button type="button" variant="ghost" onClick={() => changeOpen(false)} disabled={submitting}>
        Cancel
      </Button>
      <Button type="submit" disabled={submitting}>
        {submitting ? "Saving…" : income ? "Save changes" : cash ? "Add cash income" : "Add income"}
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
          <DialogTitle>{income ? "Edit income" : cash ? "Add cash income" : "Add income"}</DialogTitle>
          <DialogDescription>
            {income
              ? "Edit the income, then save"
              : cash ? "Income received in cash. Bank entries come from statements" : "Enter the details of the new income"}
          </DialogDescription>
        </DialogHeader>

        {formElement}
      </DialogContent>
    </Dialog>
    {confirmation.confirmation}
    </>
  );
}
