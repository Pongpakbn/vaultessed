"use client";

// Add/edit recurring bill dialog with basic validation: name and the
// schedule are required, amount must be > 0. The schedule is monthly
// (day 1–31), weekly (a weekday) or yearly (a month + day).

import { useRef, useState, type FormEvent } from "react";

import { Alert, AmountInput, Field } from "@pongpakbn/ui";
import { useConfirmedAction } from "@/hooks/use-confirmed-action";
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
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { CATEGORIES, MAX_TRANSACTION_AMOUNT } from "@/lib/constants";
import { MONTHS, WEEKDAYS } from "@/lib/format";
import { AccountSelect } from "@/components/shared/account-select";
import { FieldSelect } from "@/components/shared/field-select";
import { useEntryAccounts } from "@/hooks/use-accounts";
import { accountOptionLabel } from "@/lib/account-kinds";
import type { BillFrequency, BillInput, RecurringBill } from "@/types/finance";
import { storedLabel } from "@/lib/stored-labels";

const FREQUENCY_OPTIONS: { value: BillFrequency; label: string }[] = [
  { value: "monthly", label: "Monthly" },
  { value: "weekly", label: "Weekly" },
  { value: "yearly", label: "Yearly" },
];
const WEEKDAY_OPTIONS = WEEKDAYS.map((name, index) => ({
  value: String(index + 1),
  label: name,
}));
const DAY_OPTIONS = Array.from({ length: 31 }, (_, index) => ({
  value: String(index + 1),
  label: String(index + 1),
}));
const MONTH_OPTIONS = MONTHS.map((name, index) => ({
  value: String(index + 1),
  label: name,
}));

type FormErrors = {
  name?: string;
  amount?: string;
  dueDay?: string;
};

export function BillForm({
  open,
  onOpenChange,
  bill,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** When set, the form edits this bill; otherwise it creates a new one. */
  bill: RecurringBill | null;
  /** May be async (database write) — the dialog closes only on success. */
  onSubmit: (values: BillInput) => void | Promise<void>;
}) {
  const [name, setName] = useState(bill?.name ?? "");
  const [amount, setAmount] = useState(bill ? String(bill.amount) : "");
  const [frequency, setFrequency] = useState<BillFrequency>(bill?.frequency ?? "monthly");
  const [dueDay, setDueDay] = useState(bill ? String(bill.dueDay) : "1");
  const [dueMonth, setDueMonth] = useState(String(bill?.dueMonth ?? 1));
  const [category, setCategory] = useState(bill?.category ?? "สาธารณูปโภค");
  const [isActive, setIsActive] = useState(bill?.isActive ?? true);
  // Accounts (migration 047): where the bill is paid from, or which credit card it pays.
  const { accounts } = useEntryAccounts();
  const cards = accounts.filter(a => a.kind === "credit_card");
  const [isCardBill, setIsCardBill] = useState(!!bill?.cardAccountId);
  const [cardId, setCardId] = useState(bill?.cardAccountId ?? "");
  const [payFrom, setPayFrom] = useState(bill?.accountId ?? "");
  const [errors, setErrors] = useState<FormErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const writeLock = useRef(false);
  const [saveError, setSaveError] = useState("");
  const confirmation = useConfirmedAction();
  const draft = JSON.stringify({ name, amount, frequency, dueDay, dueMonth, category, isActive, isCardBill, cardId, payFrom });
  const [initialDraft] = useState(draft);
  function changeOpen(next: boolean) {
    if (writeLock.current || confirmation.busy) return;
    if (!next && draft !== initialDraft) confirmation.request({ title: "Discard unsaved changes?", description: "What you entered in this form will not be saved", confirmLabel: "Discard", destructive: true, action: () => onOpenChange(false) });
    else onOpenChange(next);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (writeLock.current) return;
    setSaveError("");

    const amountNumber = Number(amount);
    const dueDayNumber = Number(dueDay);
    const nextErrors: FormErrors = {};
    if (!name.trim()) {
      nextErrors.name = "Enter a bill name";
    }
    if (!amount.trim() || Number.isNaN(amountNumber) || amountNumber <= 0) {
      nextErrors.amount = "Enter an amount above 0";
    } else if (amountNumber > MAX_TRANSACTION_AMOUNT) {
      nextErrors.amount = "The amount is too high (up to 10,000,000 baht)";
    } else if (Math.round(amountNumber * 100) / 100 !== amountNumber) {
      nextErrors.amount = "Use up to 2 decimal places";
    }
    const maxDay = frequency === "weekly" ? 7 : 31;
    if (
      !dueDay.trim() ||
      Number.isNaN(dueDayNumber) ||
      !Number.isInteger(dueDayNumber) ||
      dueDayNumber < 1 ||
      dueDayNumber > maxDay
    ) {
      nextErrors.dueDay =
        frequency === "weekly"
          ? "Choose a day of the week"
          : "Enter the due day as a whole number from 1 to 31";
    }
    if (isCardBill && !cardId) { setSaveError("Choose the credit card this bill pays"); return; }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    writeLock.current = true;
    setSubmitting(true);
    try {
      await onSubmit({
        name: name.trim(),
        amount: amountNumber,
        frequency,
        dueDay: dueDayNumber,
        dueMonth: frequency === "yearly" ? Number(dueMonth) : null,
        category,
        isActive,
        // Sent only when set or being cleared, so a database from before migration 047 still saves ordinary bills.
        ...(isCardBill && cardId ? { cardAccountId: cardId, accountId: null } : bill?.cardAccountId ? { cardAccountId: null } : {}),
        ...(!isCardBill && payFrom ? { accountId: payFrom } : bill?.accountId && (isCardBill || !payFrom) ? { accountId: null } : {}),
      });
      onOpenChange(false); // close only after the write succeeded
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "Could not save. Please try again");
    } finally {
      writeLock.current = false;
      setSubmitting(false);
    }
  }

  const footer = (
    <DialogFooter>
      <Button type="button" variant="ghost" onClick={() => changeOpen(false)} disabled={submitting}>
        Cancel
      </Button>
      <Button type="submit" disabled={submitting}>
        {submitting ? "Saving…" : bill ? "Save changes" : "Add recurring bill"}
      </Button>
    </DialogFooter>
  );

  return (
    <>
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{bill ? "Edit recurring bill" : "Add recurring bill"}</DialogTitle>
          <DialogDescription>
            {bill
              ? "Edit the bill, then save"
              : "Enter a bill that repeats monthly, weekly or yearly"}
          </DialogDescription>
        </DialogHeader>

        <DialogForm onSubmit={handleSubmit} noValidate disabled={submitting} footer={footer}>
          {saveError ? <Alert tone="danger" title={saveError} /> : null}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Bill name" id="bill-name" required error={errors.name} className="sm:col-span-2">
              <Input value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. Internet" />
            </Field>

            <Field label="Amount (baht)" id="bill-amount" required error={errors.amount}>
              <AmountInput value={amount} onValueChange={({ value }) => setAmount(value)} placeholder="0.00" />
            </Field>

            <Field label="Frequency" id="bill-frequency" required>
              <Select
                value={frequency}
                onValueChange={(value) => {
                  const next = value as BillFrequency;
                  setFrequency(next);
                  // A day 8–31 is not a weekday; start weekly bills on Monday.
                  if (next === "weekly" && Number(dueDay) > 7) setDueDay("1");
                }}
                items={FREQUENCY_OPTIONS}
              >
                <SelectTrigger id="bill-frequency" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {FREQUENCY_OPTIONS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>

            {frequency === "weekly" ? (
              <Field label="Due every" id="bill-due-day" required error={errors.dueDay}>
                <Select value={dueDay} onValueChange={(value) => setDueDay(String(value))} items={WEEKDAY_OPTIONS}>
                  <SelectTrigger id="bill-due-day" className="w-full" aria-invalid={!!errors.dueDay}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {WEEKDAY_OPTIONS.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            ) : (
              <div className={frequency === "yearly" ? "grid grid-cols-2 gap-4 sm:col-span-2" : undefined}>
                {frequency === "yearly" ? (
                  <Field label="Month" id="bill-due-month" required>
                    <Select value={dueMonth} onValueChange={(value) => setDueMonth(String(value))} items={MONTH_OPTIONS}>
                      <SelectTrigger id="bill-due-month" className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {MONTH_OPTIONS.map((option) => (
                          <SelectItem key={option.value} value={option.value}>
                            {option.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>
                ) : null}
                <Field label="Due day" id="bill-due-day" required error={errors.dueDay}>
                  <Select value={dueDay} onValueChange={(value) => setDueDay(String(value))} items={DAY_OPTIONS}>
                    <SelectTrigger id="bill-due-day" className="w-full" aria-invalid={!!errors.dueDay}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {DAY_OPTIONS.map((option) => (
                        <SelectItem key={option.value} value={option.value}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
              </div>
            )}

            <Field label="Category" id="bill-category" required>
              <Select
                value={category}
                onValueChange={(value) => setCategory(String(value))}
                items={CATEGORIES.map((c) => ({ value: c, label: storedLabel(c) }))}
              >
                <SelectTrigger id="bill-category" className="w-full">
                  <SelectValue />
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

            {accounts.length ? <div className="space-y-3 sm:col-span-2">
              {cards.length ? <div className="flex items-center gap-2">
                <Switch id="bill-is-card" checked={isCardBill} onCheckedChange={checked => setIsCardBill(Boolean(checked))} />
                <Label htmlFor="bill-is-card" className="text-sm font-normal">This bill is a credit card payment</Label>
              </div> : null}
              {isCardBill ? <Field
                label="Card to pay"
                id="bill-card"
                hint="Paying a card is a transfer to the card, not an expense, so you record it by linking the transfer. Card debt already lowers your safe to spend, so this bill is not set aside twice when the balance comes from your accounts"
              >
                <FieldSelect id="bill-card" className="w-full" value={cardId} onValueChange={setCardId} emptyLabel="Choose card" options={cards.map(a => ({ value: a.id, label: accountOptionLabel(a) }))} />
              </Field> : <AccountSelect id="bill-account" controlClassName="w-full" accounts={accounts} value={payFrom} onChange={setPayFrom} />}
              {!isCardBill ? <p className="-mt-2 text-xs text-text-secondary">Optional. If set, a new expense created when you pay this bill goes to this account without asking again</p> : null}
            </div> : null}

            <div className="space-y-1.5">
              <Label htmlFor="bill-active">Tracking</Label>
              <div className="flex h-control-md items-center gap-2">
                <Switch
                  id="bill-active"
                  checked={isActive}
                  onCheckedChange={(checked) => setIsActive(Boolean(checked))}
                />
                <span className="text-sm text-text-secondary">
                  {isActive ? "Tracking on" : "Tracking paused"}
                </span>
              </div>
            </div>
          </div>
        </DialogForm>
      </DialogContent>
    </Dialog>
    {confirmation.confirmation}
    </>
  );
}
