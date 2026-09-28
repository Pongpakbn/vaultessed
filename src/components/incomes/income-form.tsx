"use client";

// Add/edit income dialog with basic validation:
// amount must be > 0, date and source are required.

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
import { INCOME_TYPES } from "@/lib/constants";
import { toLocalISODate } from "@/lib/finance-calc";
import type { Income, IncomeInput } from "@/types/finance";

type FormErrors = {
  amount?: string;
  incomeDate?: string;
  source?: string;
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
  onSubmit: (values: IncomeInput) => void;
}) {
  const [amount, setAmount] = useState(income ? String(income.amount) : "");
  const [incomeDate, setIncomeDate] = useState(
    income?.incomeDate ?? toLocalISODate(new Date())
  );
  const [incomeType, setIncomeType] = useState(
    income?.incomeType ?? INCOME_TYPES[0]
  );
  const [source, setSource] = useState(income?.source ?? "");
  const [note, setNote] = useState(income?.note ?? "");
  const [errors, setErrors] = useState<FormErrors>({});

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const amountNumber = Number(amount);
    const nextErrors: FormErrors = {};
    if (!amount.trim() || Number.isNaN(amountNumber) || amountNumber <= 0) {
      nextErrors.amount = "กรุณาระบุจำนวนเงินมากกว่า 0";
    }
    if (!incomeDate) {
      nextErrors.incomeDate = "กรุณาเลือกวันที่";
    }
    if (!source.trim()) {
      nextErrors.source = "กรุณาระบุแหล่งที่มา เช่น ชื่อบริษัทหรือลูกค้า";
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    onSubmit({
      amount: amountNumber,
      incomeDate,
      incomeType,
      source: source.trim(),
      note: note.trim() || null,
    });
    onOpenChange(false);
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
              />
              {errors.amount ? (
                <p className="text-xs text-destructive">{errors.amount}</p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="income-date">
                วันที่ <span className="text-destructive">*</span>
              </Label>
              <Input
                id="income-date"
                type="date"
                value={incomeDate}
                onChange={(event) => setIncomeDate(event.target.value)}
                aria-invalid={!!errors.incomeDate}
              />
              {errors.incomeDate ? (
                <p className="text-xs text-destructive">{errors.incomeDate}</p>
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

            <div className="space-y-1.5">
              <Label htmlFor="income-source">
                แหล่งที่มา <span className="text-destructive">*</span>
              </Label>
              <Input
                id="income-source"
                value={source}
                onChange={(event) => setSource(event.target.value)}
                placeholder="เช่น บริษัทสมมุติ จำกัด"
                aria-invalid={!!errors.source}
              />
              {errors.source ? (
                <p className="text-xs text-destructive">{errors.source}</p>
              ) : null}
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="income-note">หมายเหตุ</Label>
              <Textarea
                id="income-note"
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
            >
              ยกเลิก
            </Button>
            <Button type="submit">
              {income ? "บันทึกการแก้ไข" : "เพิ่มรายรับ"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
