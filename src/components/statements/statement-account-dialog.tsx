"use client";

import { useRef, useState, type FormEvent } from "react";
import { Alert, Field } from "@pongpakbn/ui";

import { FieldSelect } from "@/components/shared/field-select";
import { SegmentedControl } from "@/components/shared/segmented-control";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogForm, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { accountOptionLabel } from "@/lib/account-kinds";
import type { FinancialAccount } from "@/types/finance";

type Mode = "create" | "attach";

type Props = {
  /** Bank the statement came from ("SCB") and the last 4 digits printed on it, when there are any. */
  bank: string;
  last4: string | null;
  /** Bank accounts that can take the number. */
  candidates: FinancialAccount[];
  /** False when an account already matches this bank and number: a second one would only duplicate it. */
  canCreate?: boolean;
  onClose: () => void;
  /** Creates the account and resolves to its id. */
  onCreate: (name: string) => Promise<string>;
  /** Saves the digits on an existing account and resolves to its id. */
  onAttach: (accountId: string) => Promise<string>;
  /** Called with the account the statement now belongs to, after the dialog's work succeeded. */
  onResolved: (accountId: string) => void;
};

/**
 * Shown on the statement page when no account matches the file, so the user fixes it here instead of leaving the page
 * (which would drop the rows that were read): create "SCB ••1234", or put the number on an account they already have.
 */
export function StatementAccountDialog({ bank, last4, candidates, canCreate = true, onClose, onCreate, onAttach, onResolved }: Props) {
  const tail = last4 ? ` ••${last4}` : "";
  // An account of the same bank that has no number yet is most likely this one: offer it first, never a duplicate.
  const [mode, setMode] = useState<Mode>(candidates.length > 0 || !canCreate ? "attach" : "create");
  const [name, setName] = useState(`${bank}${tail}`);
  const [target, setTarget] = useState(candidates.length === 1 ? candidates[0].id : "");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (lock.current) return;
    if (mode === "create" ? !name.trim() : !target) return;
    lock.current = true; setBusy(true); setError("");
    try {
      const id = mode === "create" ? await onCreate(name.trim()) : await onAttach(target);
      onResolved(id);
      onClose();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not save. Please try again"); }
    finally { lock.current = false; setBusy(false); }
  }

  return (
    <Dialog open onOpenChange={next => { if (!next && !busy) onClose(); }}>
      <DialogContent className="sm:max-w-md" showCloseButton={!busy}>
        <DialogHeader>
          <DialogTitle>Statement account</DialogTitle>
          <DialogDescription>{last4 ? `This file is for the ${bank} account ending ${last4}, but none of your accounts match` : `No account number was found in this ${bank} file`}. Choose an account before saving. The entries that were read are still here</DialogDescription>
        </DialogHeader>
        <DialogForm
          onSubmit={submit}
          disabled={busy}
          footer={
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
              <Button type="submit" disabled={mode === "create" ? !name.trim() : !target}>{busy ? "Saving…" : mode === "create" ? "Create and use this account" : "Link and use this account"}</Button>
            </DialogFooter>
          }
        >
          <SegmentedControl<Mode> label="How to set the account" disabled={busy} value={mode} onChange={setMode} options={canCreate ? [["attach", "Existing account"], ["create", "New account"]] : [["attach", "Existing account"]]} />
          {mode === "create" ? (
            <Field label="Account name" id="statement-new-account" hint={<>Creates a bank account {bank}{last4 ? ` with last 4 digits ${last4}` : ""} and uses it for this statement right away</>}>
              <Input value={name} maxLength={60} disabled={busy} onChange={e => setName(e.target.value)} />
            </Field>
          ) : (
            <Field label="Existing account" id="statement-attach-account" hint={<>{last4 ? `${last4} and the bank ${bank} will be saved on the chosen account, so it is matched automatically next time` : "The chosen account will own this statement"}</>}>
              {candidates.length ? (
                <FieldSelect id="statement-attach-account" className="w-full" disabled={busy} value={target} onValueChange={setTarget} placeholder="Choose account" options={candidates.map(a => ({ value: a.id, label: accountOptionLabel(a) }))} />
              ) : <p className="text-sm text-text-secondary">Every bank account already has its last 4 digits. You can create a new account instead</p>}
            </Field>
          )}
          {error ? <Alert tone="danger" title={error} /> : null}
        </DialogForm>
      </DialogContent>
    </Dialog>
  );
}
