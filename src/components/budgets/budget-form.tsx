"use client";

// Add/edit budget dialog: category + monthly limit (> 0). monthStart
// comes from the page's selected month (always the month's first day).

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
import { CATEGORIES, MAX_TRANSACTION_AMOUNT } from "@/lib/constants";
import type { Budget, BudgetInput } from "@/types/finance";

type FormErrors = {
  category?: string;
  amount?: string;
};

export function BudgetForm({
  open,
  onOpenChange,
  budget,
  /** Categories that already have a budget this month — hidden from the add form. */
  takenCategories,
  /** Selected month ("YYYY-MM-01") the budget belongs to. */
  monthStart,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** When set, the form edits this budget; otherwise it creates a new one. */
  budget: Budget | null;
  takenCategories: string[];
  monthStart: string;
  /** May be async (database write) — the dialog closes only on success. */
  onSubmit: (values: BudgetInput) => void | Promise<void>;
}) {
  const availableCategories = CATEGORIES.filter(
    (c) => !takenCategories.includes(c) || budget?.category === c
  );

  const [category, setCategory] = useState<string>(
    budget?.category ?? availableCategories[0] ?? ""
  );
  const [amount, setAmount] = useState(budget ? String(budget.amount) : "");
  const [errors, setErrors] = useState<FormErrors>({});
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;

    const amountNumber = Number(amount);
    const nextErrors: FormErrors = {};
    if (!category) {
      nextErrors.category = "กรุณาเลือกหมวดหมู่ (ทุกหมวดมีงบแล้ว)";
    }
    if (!amount.trim() || Number.isNaN(amountNumber) || amountNumber <= 0) {
      nextErrors.amount = "กรุณาระบุงบประมาณมากกว่า 0";
    } else if (amountNumber > MAX_TRANSACTION_AMOUNT) {
      nextErrors.amount = "งบประมาณสูงเกินไป (สูงสุด 10,000,000 บาท)";
    } else if (Math.round(amountNumber * 100) / 100 !== amountNumber) {
      nextErrors.amount = "ระบุได้ไม่เกิน 2 ตำแหน่งทศนิยม";
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSubmitting(true);
    try {
      await onSubmit({
        category,
        monthStart,
        amount: amountNumber,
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
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{budget ? "แก้ไขงบประมาณ" : "เพิ่มงบประมาณ"}</DialogTitle>
          <DialogDescription>
            กำหนดวงเงินต่อเดือนของแต่ละหมวดหมู่
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div className="space-y-1.5">
            <Label htmlFor="budget-category">
              หมวดหมู่ <span className="text-destructive">*</span>
            </Label>
            <Select
              value={category}
              onValueChange={(value) => setCategory(String(value))}
              items={availableCategories.map((c) => ({ value: c, label: c }))}
            >
              <SelectTrigger id="budget-category" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {availableCategories.map((c) => (
                  <SelectItem key={c} value={c}>
                    {c}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {errors.category ? (
              <p className="text-xs text-destructive">{errors.category}</p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="budget-amount">
              งบประมาณต่อเดือน <span className="text-destructive">*</span>
            </Label>
            <Input
              id="budget-amount"
              type="number"
              step="0.01"
              min="0.01"
              inputMode="decimal"
              placeholder="0.00"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              aria-invalid={!!errors.amount}
              aria-describedby={errors.amount ? "budget-amount-error" : undefined}
            />
            {errors.amount ? (
              <p id="budget-amount-error" className="text-xs text-destructive">{errors.amount}</p>
            ) : null}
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
                : budget
                  ? "บันทึกการแก้ไข"
                  : "เพิ่มงบประมาณ"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
