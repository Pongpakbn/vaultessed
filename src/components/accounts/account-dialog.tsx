"use client";

import { useRef, useState, type FormEvent } from "react";

import { FieldSelect } from "@/components/shared/field-select";
import { Button } from "@/components/ui/button";
import { Alert, Field } from "@pongpakbn/ui";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogForm, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useConfirmedAction } from "@/hooks/use-confirmed-action";
import { ACCOUNT_KINDS, kindHasNumber } from "@/lib/account-kinds";
import { cleanAccountDetails } from "@/lib/data/transaction-analysis";
import type { AccountDetails, AccountKind, FinancialAccount } from "@/types/finance";

/** Add an account, or edit one when `account` is given. Only the last 4 digits of its number are kept. */
export function AccountDialog({ account, onClose, onSave }: {
  account?: FinancialAccount;
  onClose: () => void;
  onSave: (details: AccountDetails) => Promise<void>;
}) {
  const [name, setName] = useState(account?.name ?? "");
  const [kind, setKind] = useState<AccountKind>(account?.kind ?? "bank");
  const [institution, setInstitution] = useState(account?.institution ?? "");
  const [last4, setLast4] = useState(account?.numberLast4 ?? "");
  const [statementDay, setStatementDay] = useState(account?.statementDay ? String(account.statementDay) : "");
  const [dueDay, setDueDay] = useState(account?.dueDay ? String(account.dueDay) : "");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const confirmation = useConfirmedAction();
  const hasNumber = kindHasNumber(kind);
  const draft = JSON.stringify({ name, kind, institution, last4, statementDay, dueDay });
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
    let details: AccountDetails;
    try {
      details = cleanAccountDetails({ name, kind, institution: hasNumber ? institution : null, numberLast4: hasNumber ? last4 : null, statementDay: statementDay ? Number(statementDay) : null, dueDay: dueDay ? Number(dueDay) : null });
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Some details are not valid"); return; }
    lock.current = true; setBusy(true); setError("");
    try { await onSave(details); onClose(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not save. Please try again"); }
    finally { lock.current = false; setBusy(false); }
  }

  return (
    <>
    <Dialog open onOpenChange={next => { if (!next) requestClose(); }}>
      <DialogContent className="sm:max-w-md" showCloseButton={!busy}>
        <DialogHeader>
          <DialogTitle>{account ? "Edit account" : "Add account"}</DialogTitle>
          <DialogDescription>An account with its last 4 digits set is picked automatically when you import its statement</DialogDescription>
        </DialogHeader>
        <DialogForm
          onSubmit={submit}
          noValidate
          disabled={busy}
          footer={
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={requestClose}>Cancel</Button>
              <Button type="submit">{busy ? "Saving…" : account ? "Save changes" : "Add account"}</Button>
            </DialogFooter>
          }
        >
          {error ? <Alert tone="danger" title={error} /> : null}
          <Field label="Account name" id="account-name">
            <Input autoFocus required maxLength={60} placeholder="e.g. SCB Savings" value={name} onChange={e => setName(e.target.value)} />
          </Field>
          <Field label="Type" id="account-kind">
            <FieldSelect id="account-kind" className="w-full" value={kind} onValueChange={value => setKind(value as AccountKind)} options={ACCOUNT_KINDS.map(k => ({ value: k.value, label: k.label }))} />
          </Field>
          {hasNumber ? <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Bank or provider" id="account-institution">
              <Input maxLength={40} placeholder="e.g. SCB" value={institution} onChange={e => setInstitution(e.target.value)} />
            </Field>
            <Field label="Last 4 digits" id="account-last4" required={kind === "bank" || kind === "credit_card"}>
              <Input inputMode="numeric" autoComplete="off" placeholder="1234" className="tabular-nums" value={last4}
                onChange={e => setLast4(e.target.value.replace(/\D/g, "").slice(0, 4))}
                // A pasted full number ("123-4-56789-0") keeps its last 4 digits, not its first.
                onPaste={e => { const digits = e.clipboardData.getData("text").replace(/\D/g, ""); if (digits.length > 4) { e.preventDefault(); setLast4(digits.slice(-4)); } }}
                describedBy="account-last4-help" />
            </Field>
            <p id="account-last4-help" className="text-xs text-text-secondary sm:col-span-2">Enter the last 4 digits of the account or card number. Bank accounts and cards need them to match a statement to the right account. You can paste the full number; only the last 4 digits are kept</p>
          </div> : null}
          {kind === "credit_card" ? <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Statement day" id="account-statement-day">
              <Input type="number" inputMode="numeric" min={1} max={31} placeholder="e.g. 20" className="tabular-nums" value={statementDay} onChange={e => setStatementDay(e.target.value)} />
            </Field>
            <Field label="Payment due day" id="account-due-day">
              <Input type="number" inputMode="numeric" min={1} max={31} placeholder="e.g. 5" className="tabular-nums" value={dueDay} onChange={e => setDueDay(e.target.value)} />
            </Field>
            <p className="text-xs text-text-secondary sm:col-span-2">Optional. With these set, the home page shows what you owe on the card this cycle and when it is due (the card also needs an opening balance). In shorter months the last day of the month is used</p>
          </div> : null}
        </DialogForm>
      </DialogContent>
    </Dialog>
    {confirmation.confirmation}
    </>
  );
}
