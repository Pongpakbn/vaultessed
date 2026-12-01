"use client";

import { useRef, useState, type FormEvent } from "react";

import { DatePicker } from "@/components/shared/date-picker";
import { FieldSelect } from "@/components/shared/field-select";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (lock.current) return;
    const value = Number(amount);
    if (!from || !to || from === to) { setError("เลือกบัญชีต้นทางและปลายทางให้ต่างกัน"); return; }
    if (!amount.trim() || !Number.isFinite(value) || value <= 0 || value > 10_000_000 || Math.round(value * 100) !== value * 100) {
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
    <Dialog open onOpenChange={next => { if (!next && !busy) onClose(); }}>
      <DialogContent className="sm:max-w-md" showCloseButton={!busy}>
        <DialogHeader>
          <DialogTitle>บันทึกเงินโอนระหว่างบัญชี</DialogTitle>
          <DialogDescription>เก็บประวัติการโอนโดยไม่สร้างรายรับหรือรายจ่าย ภายหลังเชื่อมรายการจาก Statement เข้าการโอนนี้ได้</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} noValidate className="space-y-4">
          {error ? <p role="alert" className="text-sm text-feedback-danger-foreground">{error}</p> : null}
          <fieldset disabled={busy} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="transfer-from">จากบัญชี</Label>
                <FieldSelect id="transfer-from" className="w-full" value={from} onValueChange={value => { setFrom(value); if (value === to) setTo(""); }} placeholder="เลือกต้นทาง" options={options} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="transfer-to">ไปบัญชี</Label>
                <FieldSelect id="transfer-to" className="w-full" value={to} onValueChange={setTo} placeholder="เลือกปลายทาง" options={options.filter(o => o.value !== from)} />
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="transfer-amount">จำนวนเงิน (บาท)</Label>
                <Input id="transfer-amount" type="number" inputMode="decimal" min="0.01" max="10000000" step="0.01" placeholder="0.00" className="tabular-nums" value={amount} onChange={e => setAmount(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="transfer-date">วันที่โอน</Label>
                <DatePicker id="transfer-date" value={date} onChange={setDate} />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={onClose}>ยกเลิก</Button>
              <Button type="submit">{busy ? "กำลังบันทึก…" : "บันทึกเงินโอน"}</Button>
            </DialogFooter>
          </fieldset>
        </form>
      </DialogContent>
    </Dialog>
  );
}
