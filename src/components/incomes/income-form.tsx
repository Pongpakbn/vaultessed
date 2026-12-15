"use client";

// Add/edit income dialog with basic validation: amount must be > 0,
// date and type are required. The recording channel (source) is set
// by the data layer, not by this form.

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
import { INCOME_TYPES, MAX_TRANSACTION_AMOUNT } from "@/lib/constants";
import { toBangkokISODate } from "@/lib/finance-calc";
import { AccountSelect } from "@/components/shared/account-select";
import { useEntryAccounts } from "@/hooks/use-accounts";
import type { Income, IncomeInput } from "@/types/finance";

type FormErrors = {
  amount?: string;
  incomeDate?: string;
  incomeType?: string;
};

export function IncomeForm({
  open,
  onOpenChange,
  panel = false,
  onDirtyChange,
  income,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Draw just the form (no dialog, no title), for placing it inside another surface such as a drawer tab. */
  panel?: boolean;
  /** Whether the fields differ from when the form opened; lets a host ask before discarding them. */
  onDirtyChange?: (dirty: boolean) => void;
  /** When set, the form edits this income; otherwise it creates a new one. */
  income: Income | null;
  /** May be async (database write) — the dialog closes only on success. */
  onSubmit: (values: IncomeInput) => void | Promise<void>;
}) {
  const [amount, setAmount] = useState(income ? String(income.amount) : "");
  const [incomeDate, setIncomeDate] = useState(
    income?.incomeDate ?? toBangkokISODate(new Date())
  );
  // No preselected type (it was เงินเดือน, which feeds Safe-to-Spend): the field is required.
  const [incomeType, setIncomeType] = useState(income?.incomeType ?? "");
  const [note, setNote] = useState(income?.note ?? "");
  const [time, setTime] = useState(() => income?.occurredAt ? new Date(Date.parse(income.occurredAt) + 7 * 3600000).toISOString().slice(11, 19) : "");
  const [errors, setErrors] = useState<FormErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const submitLock = useRef(false);
  const [saveError, setSaveError] = useState("");
  const confirmation = useConfirmedAction();
  const { accounts, defaultId } = useEntryAccounts();
  // "" = untouched (the row's own account when editing, else the default account), "none" = no account.
  const currentAccountId = income?.analysis?.accountId ?? "";
  const [accountChoice, setAccountChoice] = useState("");
  const accountId = accountChoice === "none" ? "" : accountChoice || (income ? currentAccountId : defaultId);
  const draft = JSON.stringify({ amount, incomeDate, incomeType, note, time, accountChoice });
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
    if (!incomeDate) {
      nextErrors.incomeDate = "กรุณาเลือกวันที่";
    }
    if (!incomeType) {
      nextErrors.incomeType = "กรุณาเลือกประเภทรายรับ";
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      requestAnimationFrame(() => {
        const field = document.getElementById(nextErrors.amount ? "income-amount" : nextErrors.incomeDate ? "income-date" : "income-type");
        field?.focus();
        field?.scrollIntoView({ block: "nearest" });
      });
      return;
    }

    const values: IncomeInput = {
        amount: amountNumber,
        incomeDate,
        occurredAt: time ? new Date(`${incomeDate}T${time}+07:00`).toISOString() : null,
        incomeType,
        note: note.trim() || null,
        // Create tags the new row; edit sends the account only when it changed.
        ...(income ? (accountId !== currentAccountId ? { accountId: accountId || null } : {}) : accountId ? { accountId } : {}),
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
          <p role="alert" aria-atomic="true" className="sr-only">{Object.values(errors).join(" · ")}</p>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="income-amount">
                จำนวนเงิน (บาท) <span className="text-feedback-danger-foreground">*</span>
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
                <p id="income-amount-error" className="text-xs text-feedback-danger-foreground">{errors.amount}</p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="income-date">
                วันที่ <span className="text-feedback-danger-foreground">*</span>
              </Label>
              <DatePicker
                id="income-date"
                value={incomeDate}
                onChange={setIncomeDate}
                aria-invalid={!!errors.incomeDate}
                aria-describedby={errors.incomeDate ? "income-date-error" : undefined}
              />
              {errors.incomeDate ? (
                <p id="income-date-error" className="text-xs text-feedback-danger-foreground">{errors.incomeDate}</p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="income-type">
                ประเภทรายรับ <span className="text-feedback-danger-foreground">*</span>
              </Label>
              <Select
                value={incomeType || null}
                onValueChange={(value) => { setIncomeType(String(value)); setErrors(prev => ({ ...prev, incomeType: undefined })); }}
                items={INCOME_TYPES.map((t) => ({ value: t, label: t }))}
              >
                <SelectTrigger id="income-type" className="w-full" aria-invalid={!!errors.incomeType} aria-describedby={errors.incomeType ? "income-type-error" : undefined}>
                  <SelectValue placeholder="เลือกประเภทรายรับ" />
                </SelectTrigger>
                <SelectContent>
                  {INCOME_TYPES.map((t) => (
                    <SelectItem key={t} value={t}>
                      {t}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {errors.incomeType ? (
                <p id="income-type-error" className="text-xs text-feedback-danger-foreground">{errors.incomeType}</p>
              ) : null}
            </div>

          </div>
          <AccountSelect id="income-account" className="space-y-1.5" accounts={accounts} value={accountId} onChange={id => setAccountChoice(id || "none")} />
          <details open={!!income && (!!income.occurredAt || !!income.note)} className="rounded-container-sm border p-3">
            <summary className="cursor-pointer text-sm font-medium">รายละเอียดเพิ่มเติม</summary>
            <div className="mt-4 space-y-4">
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
          <div className="space-y-1.5"><Label htmlFor="income-time">เวลาทำรายการจริง (ถ้าทราบ)</Label><TimeField id="income-time" value={time} onChange={setTime} /><p className="text-xs text-text-secondary">แก้เวลาให้ตรงกับรายการ หรือเว้นว่างถ้าไม่ทราบ ไม่ใช้เวลาที่เพิ่มข้อมูลแทนเวลาทำธุรกรรม</p></div>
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
                : income
                  ? "บันทึกการแก้ไข"
                  : "เพิ่มรายรับ"}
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
          <DialogTitle>{income ? "แก้ไขรายรับ" : "เพิ่มรายรับ"}</DialogTitle>
          <DialogDescription>
            {income
              ? "แก้ไขข้อมูลรายรับแล้วกดบันทึก"
              : "กรอกข้อมูลรายรับรายการใหม่"}
          </DialogDescription>
        </DialogHeader>

        {formElement}
      </DialogContent>
    </Dialog>
    {confirmation.confirmation}
    </>
  );
}
