"use client";

import { useRef, useState, type FormEvent } from "react";

import { DatePicker } from "@/components/shared/date-picker";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (lock.current) return;
    const value = Number(amount);
    if (!amount.trim() || !Number.isFinite(value) || Math.abs(value) > 10_000_000 || Math.round(value * 100) !== value * 100) {
      setError("กรุณาระบุยอดระหว่าง −10,000,000 ถึง 10,000,000 บาท ทศนิยมไม่เกิน 2 ตำแหน่ง");
      return;
    }
    if (!date) { setError("กรุณาเลือกวันที่ของยอดนี้"); return; }
    if (date > todayInBangkok()) { setError("วันที่ของยอดต้องไม่เกินวันนี้"); return; }
    lock.current = true; setBusy(true); setError("");
    try { await onSave(value, date); onClose(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "บันทึกไม่สำเร็จ กรุณาลองใหม่"); }
    finally { lock.current = false; setBusy(false); }
  }

  return (
    <Dialog open onOpenChange={next => { if (!next && !busy) onClose(); }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>ยอดตั้งต้นของ {account.name}</DialogTitle>
          <DialogDescription>ใส่ยอดเงินในบัญชี ณ สิ้นวันที่เลือก (ดูจากแอปธนาคารหรือ Statement) รายการที่ระบุบัญชีนี้และเงินโอนหลังวันนั้นจะถูกนำมาคำนวณยอดคงเหลือ</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} noValidate className="space-y-4">
          {error ? <p role="alert" className="text-sm text-feedback-danger-foreground">{error}</p> : null}
          <fieldset disabled={busy} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="opening-balance-amount">ยอดเงิน (บาท)</Label>
              <Input id="opening-balance-amount" autoFocus type="number" step="0.01" inputMode="decimal" placeholder="0.00" value={amount} onChange={e => setAmount(e.target.value)} aria-describedby="opening-balance-help" />
              <p id="opening-balance-help" className="text-xs text-text-secondary">บัตรเครดิตหรือยอดค้างจ่าย ใส่เป็นค่าติดลบ เช่น -2500</p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="opening-balance-date">ยอดนี้ ณ สิ้นวันที่</Label>
              <DatePicker id="opening-balance-date" value={date} onChange={setDate} />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={onClose}>ยกเลิก</Button>
              <Button type="submit">{busy ? "กำลังบันทึก…" : "บันทึกยอด"}</Button>
            </DialogFooter>
          </fieldset>
        </form>
      </DialogContent>
    </Dialog>
  );
}
