"use client";

// Add/edit budget dialog: category + monthly limit (> 0). monthStart
// comes from the page's selected month (always the month's first day).

import { useRef, useState, type FormEvent } from "react";

import { Alert, AmountInput, Field } from "@pongpakbn/ui";
import { useConfirmedAction } from "@/hooks/use-confirmed-action";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogForm,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { CATEGORIES, MAX_TRANSACTION_AMOUNT } from "@/lib/constants";
import { formatMonthLabel } from "@/lib/format";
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
  const writeLock = useRef(false);
  const [saveError, setSaveError] = useState("");
  const confirmation = useConfirmedAction();
  const draft = JSON.stringify({ category, amount });
  const [initialDraft] = useState(draft);
  function changeOpen(next: boolean) {
    if (writeLock.current || confirmation.busy) return;
    if (!next && draft !== initialDraft) confirmation.request({ title: "ทิ้งข้อมูลที่ยังไม่ได้บันทึก?", description: "ข้อมูลที่กรอกในฟอร์มนี้จะไม่ถูกบันทึก", confirmLabel: "ทิ้งข้อมูล", destructive: true, action: () => onOpenChange(false) });
    else onOpenChange(next);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (writeLock.current) return;
    setSaveError("");

    const amountNumber = Number(amount);
    const nextErrors: FormErrors = {};
    if (!category || !availableCategories.includes(category as (typeof CATEGORIES)[number])) {
      nextErrors.category = "กรุณาเลือกหมวดที่ยังไม่มีงบในเดือนนี้";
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

    writeLock.current = true;
    setSubmitting(true);
    try {
      await onSubmit({
        category,
        monthStart,
        amount: amountNumber,
      });
      onOpenChange(false); // close only after the write succeeded
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "บันทึกไม่สำเร็จ กรุณาลองใหม่");
    } finally {
      writeLock.current = false;
      setSubmitting(false);
    }
  }

  const footer = (
    <DialogFooter>
      <Button type="button" variant="ghost" onClick={() => changeOpen(false)} disabled={submitting}>
        ยกเลิก
      </Button>
      <Button type="submit" disabled={submitting}>
        {submitting ? "กำลังบันทึก…" : budget ? "บันทึกการแก้ไข" : "เพิ่มงบประมาณ"}
      </Button>
    </DialogFooter>
  );

  return (
    <>
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{budget ? "แก้ไขงบประมาณ" : "เพิ่มงบประมาณ"}</DialogTitle>
          <DialogDescription>
            งบของเดือน {formatMonthLabel(monthStart.slice(0, 7))} · กำหนดวงเงินของแต่ละหมวดหมู่
          </DialogDescription>
        </DialogHeader>

        <DialogForm onSubmit={handleSubmit} noValidate disabled={submitting} footer={footer}>
          {saveError ? <Alert tone="danger" title={saveError} /> : null}
          <Field label="หมวดหมู่" id="budget-category" required error={errors.category}>
            <Select
              value={category}
              onValueChange={(value) => setCategory(String(value))}
              items={availableCategories.map((c) => ({ value: c, label: c }))}
            >
              <SelectTrigger id="budget-category" className="w-full" aria-invalid={!!errors.category}>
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
          </Field>

          <Field label="งบประมาณต่อเดือน (บาท)" id="budget-amount" required error={errors.amount}>
            <AmountInput value={amount} onValueChange={({ value }) => setAmount(value)} placeholder="0.00" />
          </Field>
        </DialogForm>
      </DialogContent>
    </Dialog>
    {confirmation.confirmation}
    </>
  );
}
