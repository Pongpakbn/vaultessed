"use client";

import { useRef, useState, type FormEvent } from "react";

import { FieldSelect } from "@/components/shared/field-select";
import { SegmentedControl } from "@/components/shared/segmented-control";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { accountOptionLabel } from "@/lib/account-kinds";
import type { FinancialAccount } from "@/types/finance";

type Mode = "create" | "attach";

type Props = {
  /** Bank the statement came from ("SCB") and the last 4 digits printed on it, when there are any. */
  bank: string;
  last4: string | null;
  /** Bank accounts that can take the number. */
  candidates: FinancialAccount[];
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
export function StatementAccountDialog({ bank, last4, candidates, onClose, onCreate, onAttach, onResolved }: Props) {
  const tail = last4 ? ` ••${last4}` : "";
  const [mode, setMode] = useState<Mode>("create");
  const [name, setName] = useState(`${bank}${tail}`);
  const [target, setTarget] = useState("");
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
          <SegmentedControl<Mode> label="วิธีระบุบัญชี" disabled={busy} value={mode} onChange={setMode} options={[["create", `สร้างบัญชี ${bank}${tail}`], ["attach", "ผูกกับบัญชีที่มีอยู่"]]} />
          {mode === "create" ? (
            <div className="space-y-1.5">
              <Label htmlFor="statement-new-account">ชื่อบัญชี</Label>
              <Input id="statement-new-account" value={name} maxLength={60} disabled={busy} onChange={e => setName(e.target.value)} />
              <p className="text-xs text-text-secondary">สร้างเป็นบัญชีธนาคาร {bank}{last4 ? ` เลข 4 ตัวท้าย ${last4}` : ""} แล้วเลือกให้ Statement นี้ทันที</p>
            </div>
          ) : (
            <div className="space-y-1.5">
              <Label htmlFor="statement-attach-account">บัญชีที่มีอยู่</Label>
              {candidates.length ? (
                <FieldSelect id="statement-attach-account" className="w-full" disabled={busy} value={target} onValueChange={setTarget} placeholder="เลือกบัญชี" options={candidates.map(a => ({ value: a.id, label: accountOptionLabel(a) }))} />
              ) : <p className="text-sm text-text-secondary">ไม่มีบัญชีธนาคารที่ยังไม่ได้ใส่เลข 4 ตัวท้าย สร้างบัญชีใหม่แทนได้</p>}
              <p className="text-xs text-text-secondary">{last4 ? `ระบบจะใส่เลข ${last4} และธนาคาร ${bank} ให้บัญชีที่เลือก ครั้งต่อไปจะจับคู่ให้อัตโนมัติ` : "บัญชีที่เลือกจะเป็นเจ้าของ Statement นี้"}</p>
            </div>
          )}
          {error ? <p role="alert" className="rounded-container-sm bg-feedback-danger-background p-3 text-sm text-feedback-danger-foreground">{error}</p> : null}
          <DialogFooter>
            <Button type="button" variant="ghost" disabled={busy} onClick={onClose}>ยกเลิก</Button>
            <Button type="submit" disabled={busy || (mode === "create" ? !name.trim() : !target)}>{busy ? "กำลังบันทึก…" : mode === "create" ? "สร้างและใช้บัญชีนี้" : "ผูกและใช้บัญชีนี้"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
