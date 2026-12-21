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
      confirmation.request({ title: "ทิ้งข้อมูลที่ยังไม่ได้บันทึก?", description: "ข้อมูลที่กรอกในฟอร์มนี้จะไม่ถูกบันทึก", confirmLabel: "ทิ้งข้อมูล", destructive: true, action: onClose });
    } else onClose();
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (lock.current) return;
    const value = Number(amount);
    if (!amount.trim() || !Number.isFinite(value) || Math.abs(value) > 10_000_000 || !hasAtMostTwoDecimals(value)) {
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
    <>
    <Dialog open onOpenChange={next => { if (!next) requestClose(); }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>ยอดตั้งต้นของ {account.name}</DialogTitle>
          <DialogDescription>ใส่ยอดเงินในบัญชี ณ สิ้นวันที่เลือก (ดูจากแอปธนาคารหรือ Statement) รายการที่ระบุบัญชีนี้และเงินโอนหลังวันนั้นจะถูกนำมาคำนวณยอดคงเหลือ</DialogDescription>
        </DialogHeader>
        <DialogForm
          onSubmit={submit}
          noValidate
          disabled={busy}
          footer={
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={requestClose}>ยกเลิก</Button>
              <Button type="submit">{busy ? "กำลังบันทึก…" : "บันทึกยอด"}</Button>
            </DialogFooter>
          }
        >
          {error ? <Alert tone="danger" title={error} /> : null}
          <Field label="ยอดเงิน (บาท)" id="opening-balance-amount" hint="บัตรเครดิตหรือยอดค้างจ่าย ใส่เป็นค่าติดลบ เช่น -2500">
            <AmountInput autoFocus allowNegative placeholder="0.00" value={amount} onValueChange={({ value }) => setAmount(value)} />
          </Field>
          <Field label="ยอดนี้ ณ สิ้นวันที่" id="opening-balance-date">
            <DatePicker id="opening-balance-date" value={date} onChange={setDate} />
          </Field>
        </DialogForm>
      </DialogContent>
    </Dialog>
    {confirmation.confirmation}
    </>
  );
}
