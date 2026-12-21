"use client";

import { hasAtMostTwoDecimals } from "@/lib/money";
import { useRef, useState, type FormEvent } from "react";

import { DatePicker } from "@/components/shared/date-picker";
import { FieldSelect } from "@/components/shared/field-select";
import { Alert, AmountInput, Field } from "@pongpakbn/ui";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogForm, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useConfirmedAction } from "@/hooks/use-confirmed-action";
import { todayInBangkok } from "@/lib/dates";
import type { FinancialAccount } from "@/types/finance";

/** Record money moved between two of the user's own accounts. It creates no income or expense. */
export function TransferDialog({ accounts, onClose, onSave }: {
  accounts: FinancialAccount[];
  onClose: () => void;
  onSave: (from: string, to: string, amount: number, date: string) => Promise<void>;
}) {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(todayInBangkok());
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const confirmation = useConfirmedAction();
  const draft = JSON.stringify({ from, to, amount, date });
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
    const value = Number(amount);
    if (!from || !to || from === to) { setError("เลือกบัญชีต้นทางและปลายทางให้ต่างกัน"); return; }
    if (!amount.trim() || !Number.isFinite(value) || value <= 0 || value > 10_000_000 || !hasAtMostTwoDecimals(value)) {
      setError("ระบุจำนวนเงินมากกว่า 0 ไม่เกิน 10,000,000 บาท ทศนิยมไม่เกิน 2 ตำแหน่ง"); return;
    }
    if (!date) { setError("กรุณาเลือกวันที่โอน"); return; }
    lock.current = true; setBusy(true); setError("");
    try { await onSave(from, to, value, date); onClose(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "บันทึกไม่สำเร็จ กรุณาลองใหม่"); }
    finally { lock.current = false; setBusy(false); }
  }

  const options = accounts.map(a => ({ value: a.id, label: a.name }));
  return (
    <>
    <Dialog open onOpenChange={next => { if (!next) requestClose(); }}>
      <DialogContent className="sm:max-w-md" showCloseButton={!busy}>
        <DialogHeader>
          <DialogTitle>บันทึกเงินโอนระหว่างบัญชี</DialogTitle>
          <DialogDescription>เก็บประวัติการโอนโดยไม่สร้างรายรับหรือรายจ่าย ภายหลังเชื่อมรายการจาก Statement เข้าการโอนนี้ได้</DialogDescription>
        </DialogHeader>
        <DialogForm
          onSubmit={submit}
          noValidate
          disabled={busy}
          footer={
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={requestClose}>ยกเลิก</Button>
              <Button type="submit">{busy ? "กำลังบันทึก…" : "บันทึกเงินโอน"}</Button>
            </DialogFooter>
          }
        >
          {error ? <Alert tone="danger" title={error} /> : null}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="จากบัญชี" id="transfer-from">
              <FieldSelect id="transfer-from" className="w-full" value={from} onValueChange={value => { setFrom(value); if (value === to) setTo(""); }} placeholder="เลือกต้นทาง" options={options} />
            </Field>
            <Field label="ไปบัญชี" id="transfer-to">
              <FieldSelect id="transfer-to" className="w-full" value={to} onValueChange={setTo} placeholder="เลือกปลายทาง" options={options.filter(o => o.value !== from)} />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="จำนวนเงิน (บาท)" id="transfer-amount">
              <AmountInput className="tabular-nums" placeholder="0.00" value={amount} onValueChange={({ value }) => setAmount(value)} />
            </Field>
            <Field label="วันที่โอน" id="transfer-date">
              <DatePicker id="transfer-date" value={date} onChange={setDate} />
            </Field>
          </div>
        </DialogForm>
      </DialogContent>
    </Dialog>
    {confirmation.confirmation}
    </>
  );
}
