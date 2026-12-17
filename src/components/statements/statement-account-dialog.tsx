"use client";

import { useRef, useState, type FormEvent } from "react";
import { Alert, Field } from "@pongpakbn/ui";

import { FieldSelect } from "@/components/shared/field-select";
import { SegmentedControl } from "@/components/shared/segmented-control";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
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
    } catch (cause) { setError(cause instanceof Error ? cause.message : "บันทึกไม่สำเร็จ กรุณาลองใหม่"); }
    finally { lock.current = false; setBusy(false); }
  }

  return (
    <Dialog open onOpenChange={next => { if (!next && !busy) onClose(); }}>
      <DialogContent className="sm:max-w-md" showCloseButton={!busy}>
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>Statement นี้เป็นของบัญชีไหน</DialogTitle>
            <DialogDescription>{last4 ? `ไฟล์นี้เป็นบัญชี ${bank} ลงท้าย ${last4} แต่ยังไม่มีบัญชีที่ตรงกัน` : `ไม่พบเลขบัญชีในไฟล์ ${bank}`} ต้องระบุบัญชีก่อนบันทึก รายการที่อ่านไว้ยังอยู่ครบ</DialogDescription>
          </DialogHeader>
          <SegmentedControl<Mode> label="วิธีระบุบัญชี" disabled={busy} value={mode} onChange={setMode} options={canCreate ? [["attach", "ผูกกับบัญชีที่มีอยู่"], ["create", `สร้างบัญชี ${bank}${tail}`]] : [["attach", "ผูกกับบัญชีที่มีอยู่"]]} />
          {mode === "create" ? (
            <Field label="ชื่อบัญชี" id="statement-new-account" hint={<>สร้างเป็นบัญชีธนาคาร {bank}{last4 ? ` เลข 4 ตัวท้าย ${last4}` : ""} แล้วเลือกให้ Statement นี้ทันที</>}>
              <Input value={name} maxLength={60} disabled={busy} onChange={e => setName(e.target.value)} />
            </Field>
          ) : (
            <Field label="บัญชีที่มีอยู่" id="statement-attach-account" hint={<>{last4 ? `ระบบจะใส่เลข ${last4} และธนาคาร ${bank} ให้บัญชีที่เลือก ครั้งต่อไปจะจับคู่ให้อัตโนมัติ` : "บัญชีที่เลือกจะเป็นเจ้าของ Statement นี้"}</>}>
              {candidates.length ? (
                <FieldSelect id="statement-attach-account" className="w-full" disabled={busy} value={target} onValueChange={setTarget} placeholder="เลือกบัญชี" options={candidates.map(a => ({ value: a.id, label: accountOptionLabel(a) }))} />
              ) : <p className="text-sm text-text-secondary">ไม่มีบัญชีธนาคารที่ยังไม่ได้ใส่เลข 4 ตัวท้าย สร้างบัญชีใหม่แทนได้</p>}
            </Field>
          )}
          {error ? <Alert tone="danger" title={error} /> : null}
          <DialogFooter>
            <Button type="button" variant="ghost" disabled={busy} onClick={onClose}>ยกเลิก</Button>
            <Button type="submit" disabled={busy || (mode === "create" ? !name.trim() : !target)}>{busy ? "กำลังบันทึก…" : mode === "create" ? "สร้างและใช้บัญชีนี้" : "ผูกและใช้บัญชีนี้"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
