"use client";

// Add/edit expense dialog with basic validation:
// amount must be > 0 and the date is required; everything else is optional
// or has a sensible default.

import { useEffect, useRef, useState, type FormEvent } from "react";

import { useConfirmedAction } from "@/hooks/use-confirmed-action";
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
import { TimeField } from "@/components/shared/time-field";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  CATEGORIES,
  MAX_MERCHANT_LENGTH,
  MAX_NOTE_LENGTH,
  MAX_TRANSACTION_AMOUNT,
  PAYMENT_METHODS,
} from "@/lib/constants";
import { toBangkokISODate } from "@/lib/finance-calc";
import { getStatusLabel } from "@/lib/format";
import { AccountSelect } from "@/components/shared/account-select";
import { useEntryAccounts } from "@/hooks/use-accounts";
import { paymentMethodForKind } from "@/lib/account-kinds";
import type { Expense, ExpenseInput, ExpenseStatus } from "@/types/finance";

const STATUS_OPTIONS: ExpenseStatus[] = ["pending", "confirmed", "cancelled"];

type FormErrors = {
  amount?: string;
  expenseDate?: string;
  category?: string;
};

export function ExpenseForm({
  open,
  onOpenChange,
  panel = false,
  onDirtyChange,
  expense,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Draw just the form (no dialog, no title), for placing it inside another surface such as a drawer tab. */
  panel?: boolean;
  /** Whether the fields differ from when the form opened; lets a host ask before discarding them. */
  onDirtyChange?: (dirty: boolean) => void;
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
  // No preselected category (it was อาหาร, so an unchanged form filed everything as food): the field is required.
  const [category, setCategory] = useState(expense?.category ?? "");
  const [paymentMethod, setPaymentMethod] = useState(
    expense?.paymentMethod ?? "none"
  );
  const [status, setStatus] = useState<ExpenseStatus>(
    expense?.status ?? "confirmed"
  );
  const [note, setNote] = useState(expense?.note ?? "");
  const [time, setTime] = useState(() => expense?.occurredAt ? new Date(Date.parse(expense.occurredAt) + 7 * 3600000).toISOString().slice(11, 19) : "");
  const { accounts, defaultId } = useEntryAccounts();
  // "" = untouched (the row's own account when editing, else the default account), "none" = no account.
  const currentAccountId = expense?.analysis?.accountId ?? "";
  const [accountChoice, setAccountChoice] = useState("");
  const accountId = accountChoice === "none" ? "" : accountChoice || (expense ? currentAccountId : defaultId);
  const [errors, setErrors] = useState<FormErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const submitLock = useRef(false);
  const [saveError, setSaveError] = useState("");
  const confirmation = useConfirmedAction();
  const draft = JSON.stringify({ amount, expenseDate, merchantName, category, paymentMethod, status, note, time, accountChoice });
  const [initialDraft] = useState(draft);
  const dirty = draft !== initialDraft;
  useEffect(() => { onDirtyChange?.(dirty); }, [dirty, onDirtyChange]);
  function changeOpen(next: boolean) {
    if (submitLock.current || confirmation.busy) return;
    if (!next && draft !== initialDraft) {
      confirmation.request({ title: "ทิ้งข้อมูลที่ยังไม่ได้บันทึก?", description: "ข้อมูลที่กรอกในฟอร์มนี้จะไม่ถูกบันทึก", confirmLabel: "ทิ้งข้อมูล", destructive: true, action: () => onOpenChange(false) });
    } else onOpenChange(next);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitLock.current) return;
    setSaveError("");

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
    if (!category) {
      nextErrors.category = "กรุณาเลือกหมวดหมู่";
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      const fieldId = nextErrors.amount ? "expense-amount" : nextErrors.expenseDate ? "expense-date" : "expense-category";
      requestAnimationFrame(() => {
        const field = document.getElementById(fieldId);
        field?.focus();
        field?.scrollIntoView({ block: "nearest" });
      });
      return;
    }

    const values: ExpenseInput = {
        amount: amountNumber,
        merchantName: merchantName.trim() || null,
        expenseDate,
        occurredAt: time ? new Date(`${expenseDate}T${time}+07:00`).toISOString() : null,
        category,
        paymentMethod: paymentMethod === "none" ? null : paymentMethod,
        // The recording channel is a fact, not a choice: new rows from
        // the web are "web", edits keep where the row came from.
        source: expense?.source ?? "web",
        status,
        note: note.trim() || null,
        // Create tags the new row; edit sends the account only when it changed.
        ...(expense ? (accountId !== currentAccountId ? { accountId: accountId || null } : {}) : accountId ? { accountId } : {}),
    };
    submitLock.current = true;
    setSubmitting(true);
    try {
      await onSubmit(values);
      onOpenChange(false);
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "บันทึกไม่สำเร็จ กรุณาลองใหม่");
    } finally {
      submitLock.current = false;
      setSubmitting(false);
    }
  }

  const formElement = (
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          {saveError ? <p role="alert" className="text-sm text-feedback-danger-foreground">{saveError}</p> : null}
          <fieldset disabled={submitting} className="space-y-4">
          <p role="alert" aria-atomic="true" className="sr-only">
            {Object.values(errors).length > 0
              ? `กรุณาตรวจสอบข้อมูล: ${Object.values(errors).join(" · ")}`
              : ""}
          </p>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="expense-amount">
                จำนวนเงิน (บาท) <span className="text-feedback-danger-foreground">*</span>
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
                aria-describedby={errors.amount ? "expense-amount-error" : undefined}
              />
              {errors.amount ? (
                <p id="expense-amount-error" className="text-xs text-feedback-danger-foreground">{errors.amount}</p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="expense-date">
                วันที่ <span className="text-feedback-danger-foreground">*</span>
              </Label>
              <DatePicker
                id="expense-date"
                value={expenseDate}
                onChange={setExpenseDate}
                aria-invalid={!!errors.expenseDate}
                aria-describedby={errors.expenseDate ? "expense-date-error" : undefined}
              />
              {errors.expenseDate ? (
                <p id="expense-date-error" className="text-xs text-feedback-danger-foreground">{errors.expenseDate}</p>
              ) : null}
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="expense-merchant">ร้านค้า / ผู้รับเงิน</Label>
              <Input
                id="expense-merchant"
                value={merchantName}
                onChange={(event) => setMerchantName(event.target.value)}
                maxLength={MAX_MERCHANT_LENGTH}
                placeholder="เช่น เซเว่นอีเลฟเว่น"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="expense-category">
                หมวดหมู่ <span className="text-feedback-danger-foreground">*</span>
              </Label>
              <Select
                value={category || null}
                onValueChange={(value) => { setCategory(String(value)); setErrors(prev => ({ ...prev, category: undefined })); }}
                items={CATEGORIES.map((c) => ({ value: c, label: c }))}
              >
                <SelectTrigger id="expense-category" className="w-full" aria-invalid={!!errors.category} aria-describedby={errors.category ? "expense-category-error" : undefined}>
                  <SelectValue placeholder="เลือกหมวดหมู่" />
                </SelectTrigger>
                <SelectContent>
                  {CATEGORIES.map((c) => (
                    <SelectItem key={c} value={c}>
                      {c}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {errors.category ? (
                <p id="expense-category-error" className="text-xs text-feedback-danger-foreground">{errors.category}</p>
              ) : null}
            </div>

          </div>
          <AccountSelect id="expense-account" className="space-y-1.5" accounts={accounts} value={accountId}
            onChange={id => { setAccountChoice(id || "none"); const implied = paymentMethodForKind(accounts.find(a => a.id === id)?.kind); if (implied && paymentMethod === "none") setPaymentMethod(implied); }} />
          <details open={!!expense && (!!expense.occurredAt || !!expense.paymentMethod || !!expense.note || expense.status !== "confirmed")} className="rounded-container-sm border p-3">
            <summary className="cursor-pointer text-sm font-medium">รายละเอียดเพิ่มเติม</summary>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2"><Label htmlFor="expense-time">เวลาทำรายการจริง (ถ้าทราบ)</Label><TimeField id="expense-time" value={time} onChange={setTime} /><p className="text-xs text-text-secondary">แก้เวลาให้ตรงกับรายการ หรือเว้นว่างถ้าไม่ทราบ ใช้ตรวจว่ารายการรวมอยู่ในยอดเงินจริงที่ตั้งไว้แล้วหรือยัง</p></div>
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
                maxLength={MAX_NOTE_LENGTH}
                placeholder="รายละเอียดเพิ่มเติม (ไม่บังคับ)"
              />
            </div>
            </div>
          </details>

          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              onClick={() => changeOpen(false)}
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
          </fieldset>
        </form>
  );
  if (panel) return <>{formElement}{confirmation.confirmation}</>;

  return (
    <>
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogContent className="sm:max-w-lg" showCloseButton={!submitting}>
        <DialogHeader>
          <DialogTitle>{expense ? "แก้ไขรายจ่าย" : "เพิ่มรายจ่าย"}</DialogTitle>
          <DialogDescription>
            {expense
              ? "แก้ไขข้อมูลรายจ่ายแล้วกดบันทึก"
              : "กรอกข้อมูลรายจ่ายรายการใหม่"}
          </DialogDescription>
        </DialogHeader>

        {formElement}
      </DialogContent>
    </Dialog>
    {confirmation.confirmation}
    </>
  );
}
