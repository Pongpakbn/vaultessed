"use client";

// Add/edit expense dialog with basic validation:
// amount must be > 0 and the date is required; everything else is optional
// or has a sensible default.

import { useState, type FormEvent } from "react";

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
import { CATEGORIES, PAYMENT_METHODS, MAX_TRANSACTION_AMOUNT } from "@/lib/constants";
import { toBangkokISODate } from "@/lib/finance-calc";
import { formatSource, getStatusLabel } from "@/lib/format";
import type {
  Expense,
  ExpenseInput,
  ExpenseSource,
  ExpenseStatus,
} from "@/types/finance";

const SOURCE_OPTIONS: ExpenseSource[] = [
  "web",
  "discord_text",
  "discord_receipt",
  "line_text",
  "line_receipt",
];
const STATUS_OPTIONS: ExpenseStatus[] = ["pending", "confirmed", "cancelled"];

type FormErrors = {
  amount?: string;
  expenseDate?: string;
};

export function ExpenseForm({
  open,
  onOpenChange,
  expense,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** When set, the form edits this expense; otherwise it creates a new one. */
  expense: Expense | null;
  /** May be async (database write) — the dialog closes only on success. */
  onSubmit: (values: ExpenseInput) => void | Promise<void>;
}) {
  const [amount, setAmount] = useState(expense ? String(expense.amount) : "");
  const [expenseDate, setExpenseDate] = useState(
    expense?.expenseDate ?? toBangkokISODate(new Date())
  );
  const [merchantName, setMerchantName] = useState(expense?.merchantName ?? "");
  const [category, setCategory] = useState(expense?.category ?? CATEGORIES[0]);
  const [paymentMethod, setPaymentMethod] = useState(
    expense?.paymentMethod ?? "none"
  );
  const [source, setSource] = useState<ExpenseSource>(expense?.source ?? "web");
  const [status, setStatus] = useState<ExpenseStatus>(
    expense?.status ?? "confirmed"
  );
  const [note, setNote] = useState(expense?.note ?? "");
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
    if (!expenseDate) {
      nextErrors.expenseDate = "กรุณาเลือกวันที่";
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSubmitting(true);
    try {
      await onSubmit({
        amount: amountNumber,
        merchantName: merchantName.trim() || null,
        expenseDate,
        category,
        paymentMethod: paymentMethod === "none" ? null : paymentMethod,
        source,
        status,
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
          <DialogTitle>{expense ? "แก้ไขรายจ่าย" : "เพิ่มรายจ่าย"}</DialogTitle>
          <DialogDescription>
            {expense
              ? "แก้ไขข้อมูลรายจ่ายแล้วกดบันทึก"
              : "กรอกข้อมูลรายจ่ายรายการใหม่"}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="expense-amount">
                จำนวนเงิน <span className="text-destructive">*</span>
              </Label>
              <Input
                id="expense-amount"
                type="number"
                step="0.01"
                min="0.01"
                inputMode="decimal"
                placeholder="0.00"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                aria-invalid={!!errors.amount}
              />
              {errors.amount ? (
                <p className="text-xs text-destructive">{errors.amount}</p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="expense-date">
                วันที่ <span className="text-destructive">*</span>
              </Label>
              <Input
                id="expense-date"
                type="date"
                value={expenseDate}
                onChange={(event) => setExpenseDate(event.target.value)}
                aria-invalid={!!errors.expenseDate}
              />
              {errors.expenseDate ? (
                <p className="text-xs text-destructive">{errors.expenseDate}</p>
              ) : null}
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="expense-merchant">ชื่อร้านค้า</Label>
              <Input
                id="expense-merchant"
                value={merchantName}
                onChange={(event) => setMerchantName(event.target.value)}
                placeholder="เช่น เซเว่นอีเลฟเว่น"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="expense-category">
                หมวดหมู่ <span className="text-destructive">*</span>
              </Label>
              <Select
                value={category}
                onValueChange={(value) => setCategory(String(value))}
                items={CATEGORIES.map((c) => ({ value: c, label: c }))}
              >
                <SelectTrigger id="expense-category" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CATEGORIES.map((c) => (
                    <SelectItem key={c} value={c}>
                      {c}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="expense-payment">วิธีชำระเงิน</Label>
              <Select
                value={paymentMethod}
                onValueChange={(value) => setPaymentMethod(String(value))}
                items={[
                  { value: "none", label: "ไม่ระบุ" },
                  ...PAYMENT_METHODS.map((m) => ({ value: m, label: m })),
                ]}
              >
                <SelectTrigger id="expense-payment" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">ไม่ระบุ</SelectItem>
                  {PAYMENT_METHODS.map((m) => (
                    <SelectItem key={m} value={m}>
                      {m}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="expense-source">แหล่งที่มา</Label>
              <Select
                value={source}
                onValueChange={(value) =>
                  setSource(value as ExpenseSource)
                }
                items={SOURCE_OPTIONS.map((s) => ({
                  value: s,
                  label: formatSource(s),
                }))}
              >
                <SelectTrigger id="expense-source" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SOURCE_OPTIONS.map((s) => (
                    <SelectItem key={s} value={s}>
                      {formatSource(s)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="expense-status">สถานะ</Label>
              <Select
                value={status}
                onValueChange={(value) => setStatus(value as ExpenseStatus)}
                items={STATUS_OPTIONS.map((s) => ({
                  value: s,
                  label: getStatusLabel(s),
                }))}
              >
                <SelectTrigger id="expense-status" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {STATUS_OPTIONS.map((s) => (
                    <SelectItem key={s} value={s}>
                      {getStatusLabel(s)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="expense-note">หมายเหตุ</Label>
              <Textarea
                id="expense-note"
                rows={2}
                value={note}
                onChange={(event) => setNote(event.target.value)}
                placeholder="รายละเอียดเพิ่มเติม (ไม่บังคับ)"
              />
            </div>
          </div>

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
                : expense
                  ? "บันทึกการแก้ไข"
                  : "เพิ่มรายจ่าย"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
