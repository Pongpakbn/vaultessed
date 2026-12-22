"use client";

// Add/edit budget dialog: category + monthly limit (> 0). monthStart
// comes from the page's selected month (always the month's first day).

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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { CATEGORIES, MAX_TRANSACTION_AMOUNT } from "@/lib/constants";
import { formatMonthLabel } from "@/lib/format";
import type { Budget, BudgetInput } from "@/types/finance";
import { storedLabel } from "@/lib/stored-labels";

type FormErrors = {
  category?: string;
  amount?: string;
};

export function BudgetForm({
  open,
  onOpenChange,
  budget,
  /** Categories that already have a budget this month — hidden from the add form. */
  takenCategories,
  /** Selected month ("YYYY-MM-01") the budget belongs to. */
  monthStart,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** When set, the form edits this budget; otherwise it creates a new one. */
  budget: Budget | null;
  takenCategories: string[];
  monthStart: string;
  /** May be async (database write) — the dialog closes only on success. */
  onSubmit: (values: BudgetInput) => void | Promise<void>;
}) {
  const availableCategories = CATEGORIES.filter(
    (c) => !takenCategories.includes(c) || budget?.category === c
  );

  const [category, setCategory] = useState<string>(
    budget?.category ?? availableCategories[0] ?? ""
  );
  const [amount, setAmount] = useState(budget ? String(budget.amount) : "");
  const [errors, setErrors] = useState<FormErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const writeLock = useRef(false);
  const [saveError, setSaveError] = useState("");
  const confirmation = useConfirmedAction();
  const draft = JSON.stringify({ category, amount });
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
    const nextErrors: FormErrors = {};
    if (!category || !availableCategories.includes(category as (typeof CATEGORIES)[number])) {
      nextErrors.category = "Choose a category that has no budget this month";
    }
    if (!amount.trim() || Number.isNaN(amountNumber) || amountNumber <= 0) {
      nextErrors.amount = "Enter a budget above 0";
    } else if (amountNumber > MAX_TRANSACTION_AMOUNT) {
      nextErrors.amount = "The budget is too high (up to 10,000,000 baht)";
    } else if (Math.round(amountNumber * 100) / 100 !== amountNumber) {
      nextErrors.amount = "Use up to 2 decimal places";
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    writeLock.current = true;
    setSubmitting(true);
    try {
      await onSubmit({
        category,
        monthStart,
        amount: amountNumber,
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
        {submitting ? "Saving…" : budget ? "Save changes" : "Add budget"}
      </Button>
    </DialogFooter>
  );

  return (
    <>
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{budget ? "Edit budget" : "Add budget"}</DialogTitle>
          <DialogDescription>
            Budget for {formatMonthLabel(monthStart.slice(0, 7))} · set a limit for each category
          </DialogDescription>
        </DialogHeader>

        <DialogForm onSubmit={handleSubmit} noValidate disabled={submitting} footer={footer}>
          {saveError ? <Alert tone="danger" title={saveError} /> : null}
          <Field label="Category" id="budget-category" required error={errors.category}>
            <Select
              value={category}
              onValueChange={(value) => setCategory(String(value))}
              items={availableCategories.map((c) => ({ value: c, label: storedLabel(c) }))}
            >
              <SelectTrigger id="budget-category" className="w-full" aria-invalid={!!errors.category}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {availableCategories.map((c) => (
                  <SelectItem key={c} value={c}>
                    {storedLabel(c)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>

          <Field label="Monthly budget (baht)" id="budget-amount" required error={errors.amount}>
            <AmountInput value={amount} onValueChange={({ value }) => setAmount(value)} placeholder="0.00" />
          </Field>
        </DialogForm>
      </DialogContent>
    </Dialog>
    {confirmation.confirmation}
    </>
  );
}
