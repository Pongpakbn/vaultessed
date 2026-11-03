"use client";

// Add/edit income dialog with basic validation: amount must be > 0,
// date and type are required. The recording channel (source) is set
// by the data layer, not by this form.

import { useState, type FormEvent } from "react";

import { DatePicker } from "@/components/shared/date-picker";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { INCOME_TYPES, MAX_TRANSACTION_AMOUNT } from "@/lib/constants";
import { toBangkokISODate } from "@/lib/finance-calc";
import type { Income, IncomeInput } from "@/types/finance";

type FormErrors = {
  amount?: string;
  incomeDate?: string;
};

export function IncomeForm({
  open,
  onOpenChange,
  income,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** When set, the form edits this income; otherwise it creates a new one. */
  income: Income | null;
  /** May be async (database write) — the dialog closes only on success. */
  onSubmit: (values: IncomeInput) => void | Promise<void>;
}) {
  const [amount, setAmount] = useState(income ? String(income.amount) : "");
  const [incomeDate, setIncomeDate] = useState(
    income?.incomeDate ?? toBangkokISODate(new Date())
  );
  const [incomeType, setIncomeType] = useState(
    income?.incomeType ?? INCOME_TYPES[0]
  );
  const [note, setNote] = useState(income?.note ?? "");
  const [time, setTime] = useState(() => income?.occurredAt ? new Date(Date.parse(income.occurredAt) + 7 * 3600000).toISOString().slice(11, 19) : income ? "" : new Date(Date.now() + 7 * 3600000).toISOString().slice(11, 19));
  const [errors, setErrors] = useState<FormErrors>({});
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;

    const amountNumber = Number(amount);
    const nextErrors: FormErrors = {};
    if (!amount.trim() || Number.isNaN(amountNumber) || amountNumber <= 0) {
      nextErrors.amount = "กรุณาระบุจำนวนเงินมากกว่า 0";
    } else if (amountNumber > MAX_TRANSACTION_AMOUNT) {
      nextErrors.amount = "จำนวนเงินสูงเกินไป (สูงสุด 10,000,000 บาท)";
    } else if (Math.round(amountNumber * 100) / 100 !== amountNumber) {
      nextErrors.amount = "ระบุได้ไม่เกิน 2 ตำแหน่งทศนิยม";
    }
    if (!incomeDate) {
      nextErrors.incomeDate = "กรุณาเลือกวันที่";
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSubmitting(true);
    try {
      await onSubmit({
        amount: amountNumber,
        incomeDate,
        occurredAt: time ? new Date(`${incomeDate}T${time}+07:00`).toISOString() : null,
        incomeType,
        note: note.trim() || null,
      });
      onOpenChange(false); // close only after the write succeeded
    } catch {
      // Failed write — keep the dialog open with the entered values;
      // the page shows the readable error.
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{income ? "แก้ไขรายรับ" : "เพิ่มรายรับ"}</DialogTitle>
          <DialogDescription>
            {income
              ? "แก้ไขข้อมูลรายรับแล้วกดบันทึก"
              : "กรอกข้อมูลรายรับรายการใหม่"}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="income-amount">
                จำนวนเงิน <span className="text-destructive">*</span>
              </Label>
              <Input
                id="income-amount"
                type="number"
                step="0.01"
                min="0.01"
                inputMode="decimal"
                placeholder="0.00"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                aria-invalid={!!errors.amount}
                aria-describedby={errors.amount ? "income-amount-error" : undefined}
              />
              {errors.amount ? (
                <p id="income-amount-error" className="text-xs text-destructive">{errors.amount}</p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="income-date">
                วันที่ <span className="text-destructive">*</span>
              </Label>
              <DatePicker
                id="income-date"
                value={incomeDate}
                onChange={setIncomeDate}
                aria-invalid={!!errors.incomeDate}
                aria-describedby={errors.incomeDate ? "income-date-error" : undefined}
              />
              {errors.incomeDate ? (
                <p id="income-date-error" className="text-xs text-destructive">{errors.incomeDate}</p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="income-type">
                ประเภทรายรับ <span className="text-destructive">*</span>
              </Label>
              <Select
                value={incomeType}
                onValueChange={(value) => setIncomeType(String(value))}
                items={INCOME_TYPES.map((t) => ({ value: t, label: t }))}
              >
                <SelectTrigger id="income-type" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {INCOME_TYPES.map((t) => (
                    <SelectItem key={t} value={t}>
                      {t}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="income-note">หมายเหตุ</Label>
              <Textarea
                id="income-note"
                rows={2}
                value={note}
                onChange={(event) => setNote(event.target.value)}
                placeholder="เช่น ชื่อบริษัทหรือลูกค้า รายละเอียดเพิ่มเติม (ไม่บังคับ)"
              />
            </div>
          </div>

          <div className="space-y-1.5"><Label htmlFor="income-time">เวลาทำรายการจริง (ถ้าทราบ)</Label><Input id="income-time" type="time" step="1" value={time} onChange={e => setTime(e.target.value)} /><p className="text-xs text-muted-foreground">แก้เวลาให้ตรงกับรายการ หรือเว้นว่างถ้าไม่ทราบ ไม่ใช้เวลาที่เพิ่มข้อมูลแทนเวลาทำธุรกรรม</p></div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={submitting}
            >
              ยกเลิก
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting
                ? "กำลังบันทึก…"
                : income
                  ? "บันทึกการแก้ไข"
                  : "เพิ่มรายรับ"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
