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
      confirmation.request({ title: "ทิ้งข้อมูลที่ยังไม่ได้บันทึก?", description: "ข้อมูลที่กรอกในฟอร์มนี้จะไม่ถูกบันทึก", confirmLabel: "ทิ้งข้อมูล", destructive: true, action: onClose });
    } else onClose();
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (lock.current) return;
    let details: AccountDetails;
    try {
      details = cleanAccountDetails({ name, kind, institution: hasNumber ? institution : null, numberLast4: hasNumber ? last4 : null, statementDay: statementDay ? Number(statementDay) : null, dueDay: dueDay ? Number(dueDay) : null });
    } catch (cause) { setError(cause instanceof Error ? cause.message : "ข้อมูลไม่ถูกต้อง"); return; }
    lock.current = true; setBusy(true); setError("");
    try { await onSave(details); onClose(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "บันทึกไม่สำเร็จ กรุณาลองใหม่"); }
    finally { lock.current = false; setBusy(false); }
  }

  return (
    <>
    <Dialog open onOpenChange={next => { if (!next) requestClose(); }}>
      <DialogContent className="sm:max-w-md" showCloseButton={!busy}>
        <DialogHeader>
          <DialogTitle>{account ? "แก้ไขบัญชี" : "เพิ่มบัญชี"}</DialogTitle>
          <DialogDescription>บัญชีที่ใส่เลข 4 ตัวท้ายไว้ จะถูกเลือกให้อัตโนมัติเมื่อนำเข้า Statement ของบัญชีนั้น</DialogDescription>
        </DialogHeader>
        <DialogForm
          onSubmit={submit}
          noValidate
          disabled={busy}
          footer={
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={requestClose}>ยกเลิก</Button>
              <Button type="submit">{busy ? "กำลังบันทึก…" : account ? "บันทึกการแก้ไข" : "เพิ่มบัญชี"}</Button>
            </DialogFooter>
          }
        >
          {error ? <Alert tone="danger" title={error} /> : null}
          <Field label="ชื่อบัญชี" id="account-name">
            <Input autoFocus required maxLength={60} placeholder="เช่น SCB ออมทรัพย์" value={name} onChange={e => setName(e.target.value)} />
          </Field>
          <Field label="ประเภท" id="account-kind">
            <FieldSelect id="account-kind" className="w-full" value={kind} onValueChange={value => setKind(value as AccountKind)} options={ACCOUNT_KINDS.map(k => ({ value: k.value, label: k.label }))} />
          </Field>
          {hasNumber ? <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_8rem]">
            <Field label="ธนาคารหรือผู้ให้บริการ" id="account-institution">
              <Input maxLength={40} placeholder="เช่น SCB" value={institution} onChange={e => setInstitution(e.target.value)} />
            </Field>
            <Field label={kind === "bank" || kind === "credit_card" ? "เลข 4 ตัวท้าย (จำเป็น)" : "เลข 4 ตัวท้าย"} id="account-last4">
              <Input inputMode="numeric" autoComplete="off" placeholder="1234" className="tabular-nums" value={last4}
                onChange={e => setLast4(e.target.value.replace(/\D/g, "").slice(0, 4))}
                // A pasted full number ("123-4-56789-0") keeps its last 4 digits, not its first.
                onPaste={e => { const digits = e.clipboardData.getData("text").replace(/\D/g, ""); if (digits.length > 4) { e.preventDefault(); setLast4(digits.slice(-4)); } }}
                describedBy="account-last4-help" />
            </Field>
            <p id="account-last4-help" className="text-xs text-text-secondary sm:col-span-2">ใส่ 4 ตัวท้ายของเลขบัญชีหรือเลขบัตร (บัญชีธนาคารและบัตรต้องใส่ เพื่อให้จับคู่ Statement ได้ถูกบัญชี) หรือวางเลขเต็มก็ได้ ระบบเก็บแค่ 4 ตัวท้าย</p>
          </div> : null}
          {kind === "credit_card" ? <div className="grid gap-4 sm:grid-cols-2">
            <Field label="วันตัดรอบ" id="account-statement-day">
              <Input type="number" inputMode="numeric" min={1} max={31} placeholder="เช่น 20" className="tabular-nums" value={statementDay} onChange={e => setStatementDay(e.target.value)} />
            </Field>
            <Field label="วันครบกำหนดชำระ" id="account-due-day">
              <Input type="number" inputMode="numeric" min={1} max={31} placeholder="เช่น 5" className="tabular-nums" value={dueDay} onChange={e => setDueDay(e.target.value)} />
            </Field>
            <p className="text-xs text-text-secondary sm:col-span-2">ไม่บังคับ ใส่แล้วหน้าแรกจะบอกยอดบัตรที่ต้องจ่ายรอบนี้และวันครบกำหนด (ต้องตั้งยอดตั้งต้นของบัตรด้วย) เดือนที่สั้นกว่าจะใช้วันสุดท้ายของเดือน</p>
          </div> : null}
        </DialogForm>
      </DialogContent>
    </Dialog>
    {confirmation.confirmation}
    </>
  );
}
