"use client";

// Add/edit recurring bill dialog with basic validation: name and the
// schedule are required, amount must be > 0. The schedule is monthly
// (day 1–31), weekly (a weekday) or yearly (a month + day).

import { useRef, useState, type FormEvent } from "react";

import { useConfirmedAction } from "@/hooks/use-confirmed-action";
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
import { Switch } from "@/components/ui/switch";
import { CATEGORIES, MAX_TRANSACTION_AMOUNT } from "@/lib/constants";
import { THAI_MONTHS, THAI_WEEKDAYS } from "@/lib/format";
import { AccountSelect } from "@/components/shared/account-select";
import { FieldSelect } from "@/components/shared/field-select";
import { useEntryAccounts } from "@/hooks/use-accounts";
import { accountOptionLabel } from "@/lib/account-kinds";
import type { BillFrequency, BillInput, RecurringBill } from "@/types/finance";

const FREQUENCY_OPTIONS: { value: BillFrequency; label: string }[] = [
  { value: "monthly", label: "รายเดือน" },
  { value: "weekly", label: "รายสัปดาห์" },
  { value: "yearly", label: "รายปี" },
];
const WEEKDAY_OPTIONS = THAI_WEEKDAYS.map((name, index) => ({
  value: String(index + 1),
  label: `วัน${name}`,
}));
const DAY_OPTIONS = Array.from({ length: 31 }, (_, index) => ({
  value: String(index + 1),
  label: String(index + 1),
}));
const MONTH_OPTIONS = THAI_MONTHS.map((name, index) => ({
  value: String(index + 1),
  label: name,
}));

type FormErrors = {
  name?: string;
  amount?: string;
  dueDay?: string;
};

export function BillForm({
  open,
  onOpenChange,
  bill,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** When set, the form edits this bill; otherwise it creates a new one. */
  bill: RecurringBill | null;
  /** May be async (database write) — the dialog closes only on success. */
  onSubmit: (values: BillInput) => void | Promise<void>;
}) {
  const [name, setName] = useState(bill?.name ?? "");
  const [amount, setAmount] = useState(bill ? String(bill.amount) : "");
  const [frequency, setFrequency] = useState<BillFrequency>(bill?.frequency ?? "monthly");
  const [dueDay, setDueDay] = useState(bill ? String(bill.dueDay) : "1");
  const [dueMonth, setDueMonth] = useState(String(bill?.dueMonth ?? 1));
  const [category, setCategory] = useState(bill?.category ?? "สาธารณูปโภค");
  const [isActive, setIsActive] = useState(bill?.isActive ?? true);
  // Accounts (migration 047): where the bill is paid from, or which credit card it pays.
  const { accounts } = useEntryAccounts();
  const cards = accounts.filter(a => a.kind === "credit_card");
  const [isCardBill, setIsCardBill] = useState(!!bill?.cardAccountId);
  const [cardId, setCardId] = useState(bill?.cardAccountId ?? "");
  const [payFrom, setPayFrom] = useState(bill?.accountId ?? "");
  const [errors, setErrors] = useState<FormErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const writeLock = useRef(false);
  const [saveError, setSaveError] = useState("");
  const confirmation = useConfirmedAction();
  const draft = JSON.stringify({ name, amount, frequency, dueDay, dueMonth, category, isActive, isCardBill, cardId, payFrom });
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
    const dueDayNumber = Number(dueDay);
    const nextErrors: FormErrors = {};
    if (!name.trim()) {
      nextErrors.name = "กรุณาระบุชื่อบิล";
    }
    if (!amount.trim() || Number.isNaN(amountNumber) || amountNumber <= 0) {
      nextErrors.amount = "กรุณาระบุจำนวนเงินมากกว่า 0";
    } else if (amountNumber > MAX_TRANSACTION_AMOUNT) {
      nextErrors.amount = "จำนวนเงินสูงเกินไป (สูงสุด 10,000,000 บาท)";
    } else if (Math.round(amountNumber * 100) / 100 !== amountNumber) {
      nextErrors.amount = "ระบุได้ไม่เกิน 2 ตำแหน่งทศนิยม";
    }
    const maxDay = frequency === "weekly" ? 7 : 31;
    if (
      !dueDay.trim() ||
      Number.isNaN(dueDayNumber) ||
      !Number.isInteger(dueDayNumber) ||
      dueDayNumber < 1 ||
      dueDayNumber > maxDay
    ) {
      nextErrors.dueDay =
        frequency === "weekly"
          ? "กรุณาเลือกวันในสัปดาห์"
          : "กรุณาระบุวันที่ครบกำหนดเป็นจำนวนเต็ม 1–31";
    }
    if (isCardBill && !cardId) { setSaveError("เลือกบัตรเครดิตที่บิลนี้ใช้จ่าย"); return; }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    writeLock.current = true;
    setSubmitting(true);
    try {
      await onSubmit({
        name: name.trim(),
        amount: amountNumber,
        frequency,
        dueDay: dueDayNumber,
        dueMonth: frequency === "yearly" ? Number(dueMonth) : null,
        category,
        isActive,
        // Sent only when set or being cleared, so a database from before migration 047 still saves ordinary bills.
        ...(isCardBill && cardId ? { cardAccountId: cardId, accountId: null } : bill?.cardAccountId ? { cardAccountId: null } : {}),
        ...(!isCardBill && payFrom ? { accountId: payFrom } : bill?.accountId && (isCardBill || !payFrom) ? { accountId: null } : {}),
      });
      onOpenChange(false); // close only after the write succeeded
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "บันทึกไม่สำเร็จ กรุณาลองใหม่");
    } finally {
      writeLock.current = false;
      setSubmitting(false);
    }
  }

  return (
    <>
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogContent className="max-h-dialog overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{bill ? "แก้ไขบิลประจำ" : "เพิ่มบิลประจำ"}</DialogTitle>
          <DialogDescription>
            {bill
              ? "แก้ไขข้อมูลบิลแล้วกดบันทึก"
              : "กรอกข้อมูลบิลที่เกิดขึ้นซ้ำ รายเดือน รายสัปดาห์ หรือรายปี"}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          {saveError ? <p role="alert" className="text-sm text-feedback-danger-foreground">{saveError}</p> : null}
          <fieldset disabled={submitting} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="bill-name">
                ชื่อบิล <span className="text-feedback-danger-foreground">*</span>
              </Label>
              <Input
                id="bill-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="เช่น ค่าอินเทอร์เน็ต"
                aria-invalid={!!errors.name}
                aria-describedby={errors.name ? "bill-name-error" : undefined}
              />
              {errors.name ? (
                <p id="bill-name-error" className="text-xs text-feedback-danger-foreground">{errors.name}</p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="bill-amount">
                จำนวนเงิน (บาท) <span className="text-feedback-danger-foreground">*</span>
              </Label>
              <Input
                id="bill-amount"
                type="number"
                step="0.01"
                min="0.01"
                inputMode="decimal"
                placeholder="0.00"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                aria-invalid={!!errors.amount}
                aria-describedby={errors.amount ? "bill-amount-error" : undefined}
              />
              {errors.amount ? (
                <p id="bill-amount-error" className="text-xs text-feedback-danger-foreground">{errors.amount}</p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="bill-frequency">
                ความถี่ <span className="text-feedback-danger-foreground">*</span>
              </Label>
              <Select
                value={frequency}
                onValueChange={(value) => {
                  const next = value as BillFrequency;
                  setFrequency(next);
                  // A day 8–31 is not a weekday; start weekly bills on Monday.
                  if (next === "weekly" && Number(dueDay) > 7) setDueDay("1");
                }}
                items={FREQUENCY_OPTIONS}
              >
                <SelectTrigger id="bill-frequency" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {FREQUENCY_OPTIONS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {frequency === "weekly" ? (
              <div className="space-y-1.5">
                <Label htmlFor="bill-due-day">
                  ครบกำหนดทุกวัน <span className="text-feedback-danger-foreground">*</span>
                </Label>
                <Select
                  value={dueDay}
                  onValueChange={(value) => setDueDay(String(value))}
                  items={WEEKDAY_OPTIONS}
                >
                  <SelectTrigger id="bill-due-day" className="w-full" aria-invalid={!!errors.dueDay} aria-describedby={errors.dueDay ? "bill-due-day-error" : undefined}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {WEEKDAY_OPTIONS.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {errors.dueDay ? (
                  <p id="bill-due-day-error" className="text-xs text-feedback-danger-foreground">{errors.dueDay}</p>
                ) : null}
              </div>
            ) : (
              <div className={frequency === "yearly" ? "grid grid-cols-2 gap-2 sm:col-span-2" : "space-y-1.5"}>
                {frequency === "yearly" ? (
                  <div className="space-y-1.5">
                    <Label htmlFor="bill-due-month">
                      เดือน <span className="text-feedback-danger-foreground">*</span>
                    </Label>
                    <Select
                      value={dueMonth}
                      onValueChange={(value) => setDueMonth(String(value))}
                      items={MONTH_OPTIONS}
                    >
                      <SelectTrigger id="bill-due-month" className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {MONTH_OPTIONS.map((option) => (
                          <SelectItem key={option.value} value={option.value}>
                            {option.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                ) : null}
                <div className="space-y-1.5">
                  <Label htmlFor="bill-due-day">
                    วันที่ครบกำหนด <span className="text-feedback-danger-foreground">*</span>
                  </Label>
                  <Select
                    value={dueDay}
                    onValueChange={(value) => setDueDay(String(value))}
                    items={DAY_OPTIONS}
                  >
                    <SelectTrigger id="bill-due-day" className="w-full" aria-invalid={!!errors.dueDay} aria-describedby={errors.dueDay ? "bill-due-day-error" : undefined}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {DAY_OPTIONS.map((option) => (
                        <SelectItem key={option.value} value={option.value}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {errors.dueDay ? (
                    <p id="bill-due-day-error" className="text-xs text-feedback-danger-foreground">{errors.dueDay}</p>
                  ) : null}
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="bill-category">
                หมวดหมู่ <span className="text-feedback-danger-foreground">*</span>
              </Label>
              <Select
                value={category}
                onValueChange={(value) => setCategory(String(value))}
                items={CATEGORIES.map((c) => ({ value: c, label: c }))}
              >
                <SelectTrigger id="bill-category" className="w-full">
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

            {accounts.length ? <div className="space-y-3 sm:col-span-2">
              {cards.length ? <div className="flex items-center gap-2">
                <Switch id="bill-is-card" checked={isCardBill} onCheckedChange={checked => setIsCardBill(Boolean(checked))} />
                <Label htmlFor="bill-is-card" className="text-sm font-normal">บิลนี้คือค่าบัตรเครดิต</Label>
              </div> : null}
              {isCardBill ? <div className="space-y-1.5">
                <Label htmlFor="bill-card">บัตรที่ต้องจ่าย</Label>
                <FieldSelect id="bill-card" className="w-full" value={cardId} onValueChange={setCardId} emptyLabel="เลือกบัตร" options={cards.map(a => ({ value: a.id, label: accountOptionLabel(a) }))} />
                <p className="text-xs text-text-secondary">การจ่ายบัตรเป็นเงินโอนเข้าบัตร ไม่ใช่รายจ่าย จึงบันทึกจ่ายโดยเชื่อมกับรายการโอนเข้าบัตร หนี้บัตรลดยอดที่ใช้ได้แล้ว บิลนี้จึงไม่ถูกกันเงินซ้ำเมื่อใช้ยอดจากบัญชี</p>
              </div> : <AccountSelect id="bill-account" accounts={accounts} value={payFrom} onChange={setPayFrom} className="space-y-1.5" />}
              {!isCardBill ? <p className="-mt-2 text-xs text-text-secondary">ไม่บังคับ ถ้าเลือก เวลากดจ่ายแบบสร้างรายจ่ายใหม่ รายจ่ายจะอยู่ในบัญชีนี้โดยไม่ต้องเลือกอีก</p> : null}
            </div> : null}

            <div className="space-y-1.5">
              <Label htmlFor="bill-active">การติดตาม</Label>
              <div className="flex h-9 items-center gap-2">
                <Switch
                  id="bill-active"
                  checked={isActive}
                  onCheckedChange={(checked) => setIsActive(Boolean(checked))}
                />
                <span className="text-sm text-text-secondary">
                  {isActive ? "เปิดติดตาม" : "พักติดตาม"}
                </span>
              </div>
            </div>
          </div>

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
                : bill
                  ? "บันทึกการแก้ไข"
                  : "เพิ่มบิลประจำ"}
            </Button>
          </DialogFooter>
          </fieldset>
        </form>
      </DialogContent>
    </Dialog>
    {confirmation.confirmation}
    </>
  );
}
