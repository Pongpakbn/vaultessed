"use client";

import { useRef, useState, type FormEvent } from "react";

import { FieldSelect } from "@/components/shared/field-select";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
  const hasNumber = kindHasNumber(kind);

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
    <Dialog open onOpenChange={next => { if (!next && !busy) onClose(); }}>
      <DialogContent className="sm:max-w-md" showCloseButton={!busy}>
        <DialogHeader>
          <DialogTitle>{account ? "แก้ไขบัญชี" : "เพิ่มบัญชี"}</DialogTitle>
          <DialogDescription>บัญชีที่ใส่เลข 4 ตัวท้ายไว้ จะถูกเลือกให้อัตโนมัติเมื่อนำเข้า Statement ของบัญชีนั้น</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} noValidate className="space-y-4">
          {error ? <p role="alert" className="text-sm text-feedback-danger-foreground">{error}</p> : null}
          <fieldset disabled={busy} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="account-name">ชื่อบัญชี</Label>
              <Input id="account-name" autoFocus required maxLength={60} placeholder="เช่น SCB ออมทรัพย์" value={name} onChange={e => setName(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="account-kind">ประเภท</Label>
              <FieldSelect id="account-kind" className="w-full" value={kind} onValueChange={value => setKind(value as AccountKind)} options={ACCOUNT_KINDS.map(k => ({ value: k.value, label: k.label }))} />
            </div>
            {hasNumber ? <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_8rem]">
              <div className="space-y-1.5">
                <Label htmlFor="account-institution">ธนาคารหรือผู้ให้บริการ</Label>
                <Input id="account-institution" maxLength={40} placeholder="เช่น SCB" value={institution} onChange={e => setInstitution(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="account-last4">เลข 4 ตัวท้าย</Label>
                <Input id="account-last4" inputMode="numeric" autoComplete="off" placeholder="1234" className="tabular-nums" value={last4}
                  onChange={e => setLast4(e.target.value.replace(/\D/g, "").slice(0, 4))}
                  // A pasted full number ("123-4-56789-0") keeps its last 4 digits, not its first.
                  onPaste={e => { const digits = e.clipboardData.getData("text").replace(/\D/g, ""); if (digits.length > 4) { e.preventDefault(); setLast4(digits.slice(-4)); } }}
                  aria-describedby="account-last4-help" />
              </div>
              <p id="account-last4-help" className="text-xs text-text-secondary sm:col-span-2">ไม่บังคับ ใส่ 4 ตัวท้ายของเลขบัญชีหรือเลขบัตร หรือวางเลขเต็มก็ได้ ระบบเก็บแค่ 4 ตัวท้าย</p>
            </div> : null}
            {kind === "credit_card" ? <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="account-statement-day">วันตัดรอบ</Label>
                <Input id="account-statement-day" type="number" inputMode="numeric" min={1} max={31} placeholder="เช่น 20" className="tabular-nums" value={statementDay} onChange={e => setStatementDay(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="account-due-day">วันครบกำหนดชำระ</Label>
                <Input id="account-due-day" type="number" inputMode="numeric" min={1} max={31} placeholder="เช่น 5" className="tabular-nums" value={dueDay} onChange={e => setDueDay(e.target.value)} />
              </div>
              <p className="text-xs text-text-secondary sm:col-span-2">ไม่บังคับ ใส่แล้วหน้าแรกจะบอกยอดบัตรที่ต้องจ่ายรอบนี้และวันครบกำหนด (ต้องตั้งยอดตั้งต้นของบัตรด้วย) เดือนที่สั้นกว่าจะใช้วันสุดท้ายของเดือน</p>
            </div> : null}
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={onClose}>ยกเลิก</Button>
              <Button type="submit">{busy ? "กำลังบันทึก…" : account ? "บันทึกการแก้ไข" : "เพิ่มบัญชี"}</Button>
            </DialogFooter>
          </fieldset>
        </form>
      </DialogContent>
    </Dialog>
  );
}
