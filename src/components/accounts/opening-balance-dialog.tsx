"use client";

import { hasAtMostTwoDecimals } from "@/lib/money";
import { useRef, useState, type FormEvent } from "react";

import { DatePicker } from "@/components/shared/date-picker";
import { Alert, AmountInput, Field } from "@pongpakbn/ui";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogForm, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useConfirmedAction } from "@/hooks/use-confirmed-action";
import { todayInBangkok } from "@/lib/dates";
import type { FinancialAccount } from "@/types/finance";

/**
 * Set an account's balance as of the end of a day (from the bank app or a statement). The page then
 * adds tagged rows and transfers dated after that day. Negative is allowed for credit cards.
 */
export function OpeningBalanceDialog({ account, onClose, onSave }: {
  account: FinancialAccount;
  onClose: () => void;
  onSave: (balance: number, date: string) => Promise<void>;
}) {
  const [amount, setAmount] = useState(account.openingBalance != null ? String(account.openingBalance) : "");
  const [date, setDate] = useState(account.openingBalanceDate ?? todayInBangkok());
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const confirmation = useConfirmedAction();
  const draft = JSON.stringify({ amount, date });
  const [initialDraft] = useState(draft);

  function requestClose() {
    if (lock.current || confirmation.busy) return;
    if (draft !== initialDraft) {
      confirmation.request({ title: "Discard unsaved changes?", description: "What you entered in this form will not be saved", confirmLabel: "Discard", destructive: true, action: onClose });
    } else onClose();
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (lock.current) return;
    const value = Number(amount);
    if (!amount.trim() || !Number.isFinite(value) || Math.abs(value) > 10_000_000 || !hasAtMostTwoDecimals(value)) {
      setError("Enter an amount between −10,000,000 and 10,000,000 baht with up to 2 decimal places");
      return;
    }
    if (!date) { setError("Choose the date of this balance"); return; }
    if (date > todayInBangkok()) { setError("The balance date cannot be in the future"); return; }
    lock.current = true; setBusy(true); setError("");
    try { await onSave(value, date); onClose(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not save. Please try again"); }
    finally { lock.current = false; setBusy(false); }
  }

  return (
    <>
    <Dialog open onOpenChange={next => { if (!next) requestClose(); }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Opening balance</DialogTitle>
          <DialogDescription>{account.name} · enter the balance at the end of the chosen day (see your bank app or statement). Entries tagged to this account and transfers after that day are added to work out the current balance</DialogDescription>
        </DialogHeader>
        <DialogForm
          onSubmit={submit}
          noValidate
          disabled={busy}
          footer={
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={requestClose}>Cancel</Button>
              <Button type="submit">{busy ? "Saving…" : "Save balance"}</Button>
            </DialogFooter>
          }
        >
          {error ? <Alert tone="danger" title={error} /> : null}
          <Field label="Balance (baht)" id="opening-balance-amount" hint="For a credit card or money owed, enter a negative amount, e.g. -2500">
            <AmountInput autoFocus allowNegative placeholder="0.00" value={amount} onValueChange={({ value }) => setAmount(value)} />
          </Field>
          <Field label="Balance at the end of" id="opening-balance-date">
            <DatePicker id="opening-balance-date" value={date} onChange={setDate} />
          </Field>
        </DialogForm>
      </DialogContent>
    </Dialog>
    {confirmation.confirmation}
    </>
  );
}
