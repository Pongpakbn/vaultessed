"use client";

// Financial settings page (/settings/finance) — the manual inputs of
// safe-to-spend. The breakdown is computed by the shared pure function
// @/lib/finance/safe-to-spend (never inline in a component), using the
// user's real bills and transactions. The balance field opens on the
// LIVE balance (stated balance adjusted by later transactions), so
// saving it unchanged restates the same number as of now.

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { PiggyBank, TriangleAlert } from "lucide-react";
import Link from "next/link";

import { SettingsSection } from "@/components/settings/settings-section";
import { DatePicker } from "@/components/shared/date-picker";
import { EmptyState } from "@/components/shared/empty-state";
import { SignedAmount } from "@/components/shared/signed-amount";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  loadFinanceSnapshot,
  type FinanceSnapshot,
} from "@/lib/data/dashboard-core";
import {
  isFinancialSettingsError,
  upsertFinancialSettings,
  updateFinancialPreferences,
  updateActualBalance,
} from "@/lib/data/financial-settings";
import { toBangkokISODate } from "@/lib/finance-calc";
import { calculateSafeToSpend } from "@/lib/finance/safe-to-spend";
import { formatCurrency, formatDate, type AmountSign } from "@/lib/format";
import { notify } from "@/lib/notify";
import {
  describeError,
  getSupabaseBrowserClient,
  isSupabaseConfigured,
} from "@/lib/supabase/client";

const DAY_OPTIONS = Array.from({ length: 31 }, (_, index) => ({
  value: String(index + 1),
  label: String(index + 1),
}));

type FormErrors = {
  currentBalance?: string;
  safetyBuffer?: string;
  plannedSavings?: string;
  incomeDay?: string;
  nextIncomeDate?: string;
  nextIncomeAmount?: string;
};

type Loaded = Pick<
  FinanceSnapshot,
  "financialSettings" | "safeToSpend" | "bills" | "expenses" | "incomes"
>;

const roundBaht = (amount: number) => Math.round(amount * 100) / 100;

/** Monthly payday (moves on by itself) or a one-off date. */
type IncomeMode = "monthly" | "once";

function settingsErrorMessage(error: unknown): string {
  if (isFinancialSettingsError(error)) {
    if (error.kind === "not_authenticated") {
      return "การใช้งานต้องเข้าสู่ระบบก่อน";
    }
    return error.message;
  }
  return describeError(error);
}

export function FinanceSettingsContent() {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<FormErrors>({});

  const [currentBalance, setCurrentBalance] = useState("");
  const [actualBalance, setActualBalance] = useState("");
  const [savingBalance, setSavingBalance] = useState(false);
  const [safetyBuffer, setSafetyBuffer] = useState("");
  const [plannedSavings, setPlannedSavings] = useState("");
  const [incomeMode, setIncomeMode] = useState<IncomeMode>("monthly");
  const [incomeDay, setIncomeDay] = useState("");
  const [nextIncomeDate, setNextIncomeDate] = useState("");
  const [nextIncomeAmount, setNextIncomeAmount] = useState("");

  // Load the user's settings + bills once (mock mode without env never
  // reaches this page behind the proxy, but stays honest if it does).
  useEffect(() => {
    if (!isSupabaseConfigured) return;
    let cancelled = false;
    const client = getSupabaseBrowserClient();
    if (!client) return;
    const now = new Date();
    loadFinanceSnapshot(client, null, `${toBangkokISODate(now).slice(0, 7)}-01`, now)
      .then((snapshot) => {
        if (cancelled) return;
        setLoaded(snapshot);
        const settings = snapshot.financialSettings;
        if (settings) {
          setCurrentBalance(
            String(roundBaht(snapshot.safeToSpend?.liveBalance ?? settings.currentBalance))
          );
          setSafetyBuffer(String(settings.safetyBuffer));
          setPlannedSavings(settings.plannedSavings ? String(settings.plannedSavings) : "");
          setIncomeMode(
            settings.incomeDay == null && settings.nextIncomeDate ? "once" : "monthly"
          );
          setIncomeDay(settings.incomeDay != null ? String(settings.incomeDay) : "");
          setNextIncomeDate(settings.nextIncomeDate ?? "");
          setNextIncomeAmount(
            settings.nextIncomeAmount != null
              ? String(settings.nextIncomeAmount)
              : ""
          );
        }
      })
      .catch((error) => {
        if (!cancelled) setLoadError(settingsErrorMessage(error));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  /** What the dashboard will show right after saving: the typed
   *  balance restated as of now. */
  const preview = useMemo(() => {
    if (!loaded) return null;
    const balance = Number(currentBalance);
    const buffer = Number(safetyBuffer);
    const savings = Number(plannedSavings);
    const incomeAmount = nextIncomeAmount.trim() ? Number(nextIncomeAmount) : null;
    const day = Number(incomeDay);
    const validDay =
      incomeMode === "monthly" && Number.isInteger(day) && day >= 1 && day <= 31;
    if (Number.isNaN(balance) || Number.isNaN(buffer)) return null;
    const now = new Date();
    return calculateSafeToSpend({
      currentBalance: loaded.financialSettings?.currentBalance ?? balance,
      balanceAsOf: loaded.financialSettings?.balanceAsOf ?? now.toISOString(),
      safetyBuffer: Number.isNaN(buffer) ? 0 : buffer,
      plannedSavings: Number.isNaN(savings) ? 0 : savings,
      incomeDay: validDay ? day : null,
      nextIncomeDate: incomeMode === "once" ? nextIncomeDate || null : null,
      nextIncomeAmount:
        incomeAmount != null && !Number.isNaN(incomeAmount) ? incomeAmount : null,
      bills: loaded.bills,
      expenses: loaded.expenses,
      incomes: loaded.incomes,
      now,
    });
  }, [loaded, currentBalance, safetyBuffer, plannedSavings, incomeMode, incomeDay, nextIncomeDate, nextIncomeAmount]);

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || savingBalance) return;

    const balance = Number(currentBalance);
    const buffer = Number(safetyBuffer);
    const savings = plannedSavings.trim() ? Number(plannedSavings) : 0;
    const incomeAmount = nextIncomeAmount.trim()
      ? Number(nextIncomeAmount)
      : null;
    const day = incomeDay.trim() ? Number(incomeDay) : null;

    const nextErrors: FormErrors = {};
    if (!loaded?.financialSettings && (!currentBalance.trim() || Number.isNaN(balance))) {
      nextErrors.currentBalance = "กรุณาระบุยอดเงินปัจจุบันเป็นตัวเลข";
    }
    if (!safetyBuffer.trim() || Number.isNaN(buffer) || buffer < 0) {
      nextErrors.safetyBuffer = "กรุณาระบุเงินสำรองขั้นต่ำเป็นตัวเลขตั้งแต่ 0 ขึ้นไป";
    }
    if (Number.isNaN(savings) || savings < 0) {
      nextErrors.plannedSavings = "เงินออมตามแผนต้องเป็นตัวเลขตั้งแต่ 0 ขึ้นไป (หรือเว้นว่าง)";
    }
    if (
      incomeMode === "monthly" &&
      day != null &&
      (!Number.isInteger(day) || day < 1 || day > 31)
    ) {
      nextErrors.incomeDay = "วันที่ต้องเป็นตัวเลข 1–31";
    }
    if (
      incomeMode === "once" &&
      nextIncomeDate &&
      !/^\d{4}-\d{2}-\d{2}$/.test(nextIncomeDate)
    ) {
      nextErrors.nextIncomeDate = "รูปแบบวันที่ไม่ถูกต้อง";
    }
    if (
      incomeAmount != null &&
      (Number.isNaN(incomeAmount) || incomeAmount <= 0)
    ) {
      nextErrors.nextIncomeAmount = "รายรับครั้งถัดไปต้องมากกว่า 0 (หรือเว้นว่าง)";
    }
    if (incomeAmount != null && incomeMode === "monthly" && day == null) {
      nextErrors.incomeDay = "กรุณาระบุวันที่ได้รับเงินทุกเดือนด้วย";
    }
    if (incomeAmount != null && incomeMode === "once" && !nextIncomeDate) {
      nextErrors.nextIncomeDate = "กรุณาระบุวันที่รายรับครั้งถัดไปด้วย";
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSaving(true);
    try {
      const preferences = {
        safetyBuffer: buffer,
        plannedSavings: savings,
        incomeDay: incomeMode === "monthly" ? day : null,
        nextIncomeDate: incomeMode === "once" ? nextIncomeDate || null : null,
        nextIncomeAmount: incomeAmount,
      };
      const settings = loaded?.financialSettings
        ? await updateFinancialPreferences(preferences)
        : await upsertFinancialSettings({ ...preferences, currentBalance: balance });
      setLoaded((prev) => (prev ? { ...prev, financialSettings: settings } : prev));
      notify.success("บันทึกข้อมูลการเงินเรียบร้อย");
    } catch (error) {
      notify.error(settingsErrorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  async function handleBalanceSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savingBalance || saving || !actualBalance.trim()) return;
    setSavingBalance(true);
    try {
      const settings = await updateActualBalance(Number(actualBalance));
      setLoaded(prev => prev ? { ...prev, financialSettings: settings } : prev);
      setActualBalance("");
      notify.success("อัปเดตยอดเงินจริงแล้ว");
      const client = getSupabaseBrowserClient();
      if (client) {
        try {
          const now = new Date();
          setLoaded(await loadFinanceSnapshot(client, null, `${toBangkokISODate(now).slice(0, 7)}-01`, now));
        } catch { notify.info("บันทึกยอดแล้ว แต่โหลดภาพรวมใหม่ไม่สำเร็จ กรุณารีเฟรชหน้า"); }
      }
    } catch (error) { notify.error(settingsErrorMessage(error)); }
    finally { setSavingBalance(false); }
  }

  if (loadError) {
    return (
      <EmptyState
        icon={<TriangleAlert className="size-8 text-destructive/70" />}
        title="โหลดข้อมูลไม่สำเร็จ"
        description={loadError}
      />
    );
  }

  if (loaded === null) {
    return (
      <div className="space-y-3 py-4">
        <Skeleton className="mx-auto h-6 w-48" />
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-full" />
        <p className="text-center text-sm text-muted-foreground">
          กำลังโหลดการตั้งค่า…
        </p>
      </div>
    );
  }

  return (
    <>
      {loaded.financialSettings ? <SettingsSection title="อัปเดตยอดเงินจริง" description="กรอกยอดรวมที่ตรวจสอบจากบัญชีของคุณ ณ ตอนนี้ การบันทึกส่วนนี้จะตั้งยอดและเวลาอ้างอิงใหม่">
        <form onSubmit={handleBalanceSave} className="space-y-3">
          <Label htmlFor="actual-balance">ยอดเงินจริง ณ ตอนนี้</Label>
          <Input id="actual-balance" type="number" step="0.01" inputMode="decimal" value={actualBalance} onChange={e => setActualBalance(e.target.value)} placeholder="กรอกยอดที่ตรวจสอบแล้ว" disabled={savingBalance || saving} required />
          <Button type="submit" disabled={savingBalance || saving || !actualBalance.trim()}>{savingBalance ? "กำลังบันทึก…" : "อัปเดตยอดเงินจริง"}</Button>
        </form>
      </SettingsSection> : null}
      <SettingsSection
        title="ข้อมูลการเงินของคุณ"
        description={
          loaded.financialSettings
            ? "แก้ไขข้อมูลแล้วกดบันทึก — ยอดใช้ได้อย่างปลอดภัยบนแดชบอร์ดจะอัปเดตตาม"
            : "ยังไม่เคยตั้งค่า — กรอกข้อมูลเบื้องต้นเพื่อเริ่มใช้งาน"
        }
      >
        <form onSubmit={handleSave} className="space-y-4" noValidate>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {!loaded.financialSettings ? <div className="space-y-1.5">
              <Label htmlFor="current-balance">
                ยอดเงินปัจจุบัน <span className="text-destructive">*</span>
              </Label>
              <Input
                id="current-balance"
                type="number"
                step="0.01"
                inputMode="decimal"
                placeholder="0.00"
                value={currentBalance}
                onChange={(event) => setCurrentBalance(event.target.value)}
                aria-invalid={!!errors.currentBalance}
                aria-describedby={errors.currentBalance ? "current-balance-error current-balance-hint" : "current-balance-hint"}
              />
              {errors.currentBalance ? (
                <p id="current-balance-error" className="text-xs text-destructive">
                  {errors.currentBalance}
                </p>
              ) : null}
              <p id="current-balance-hint" className="text-xs text-muted-foreground">กรอกยอดเงินจริงที่ตรวจสอบแล้ว ณ ตอนตั้งค่าครั้งแรก</p>
            </div> : null}

            <div className="space-y-1.5">
              <Label htmlFor="safety-buffer">
                เงินสำรองขั้นต่ำ <span className="text-destructive">*</span>
              </Label>
              <Input
                id="safety-buffer"
                type="number"
                step="0.01"
                min="0"
                inputMode="decimal"
                placeholder="0.00"
                value={safetyBuffer}
                onChange={(event) => setSafetyBuffer(event.target.value)}
                aria-invalid={!!errors.safetyBuffer}
                aria-describedby={errors.safetyBuffer ? "safety-buffer-error" : undefined}
              />
              {errors.safetyBuffer ? (
                <p id="safety-buffer-error" className="text-xs text-destructive">
                  {errors.safetyBuffer}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="planned-savings">เงินออมตามแผน</Label>
              <Input
                id="planned-savings"
                type="number"
                step="0.01"
                min="0"
                inputMode="decimal"
                placeholder="0.00 (ไม่บังคับ)"
                value={plannedSavings}
                onChange={(event) => setPlannedSavings(event.target.value)}
                aria-invalid={!!errors.plannedSavings}
                aria-describedby={errors.plannedSavings ? "planned-savings-error planned-savings-hint" : "planned-savings-hint"}
              />
              {errors.plannedSavings ? (
                <p id="planned-savings-error" className="text-xs text-destructive">
                  {errors.plannedSavings}
                </p>
              ) : null}
              <p id="planned-savings-hint" className="text-xs text-muted-foreground">
                เงินที่ตั้งใจเก็บไว้ก่อนรับเงินครั้งถัดไป หักออกจากยอดที่ใช้ได้
              </p>
            </div>

            <div className="flex items-center justify-between gap-2 sm:col-span-2">
              <span className="text-label-md">รอบรับเงิน</span>
              <ToggleGroup
                aria-label="รอบรับเงิน"
                size="sm"
                spacing={1}
                value={[incomeMode]}
                onValueChange={(value) => {
                  if (value[0]) setIncomeMode(value[0] as IncomeMode);
                }}
              >
                <ToggleGroupItem value="monthly">ทุกเดือน</ToggleGroupItem>
                <ToggleGroupItem value="once">ระบุวันที่</ToggleGroupItem>
              </ToggleGroup>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor={incomeMode === "monthly" ? "income-day" : "next-income-date"}>
                {incomeMode === "monthly"
                  ? "รับเงินทุกเดือน วันที่"
                  : "วันที่รายรับครั้งถัดไป"}
              </Label>
              {incomeMode === "monthly" ? (
                <>
                  <Select
                    value={incomeDay === "" ? null : incomeDay}
                    onValueChange={(value) => setIncomeDay(value === null ? "" : String(value))}
                    items={DAY_OPTIONS}
                  >
                    <SelectTrigger
                      id="income-day"
                      className="w-full"
                      aria-invalid={!!errors.incomeDay}
                      aria-describedby={errors.incomeDay ? "income-day-error income-day-hint" : "income-day-hint"}
                    >
                      <SelectValue placeholder="เลือกวันที่" />
                    </SelectTrigger>
                    <SelectContent>
                      {DAY_OPTIONS.map((option) => (
                        <SelectItem key={option.value} value={option.value}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {errors.incomeDay ? (
                    <p id="income-day-error" className="text-xs text-destructive">{errors.incomeDay}</p>
                  ) : null}
                  <p id="income-day-hint" className="text-xs text-muted-foreground">
                    {preview?.nextIncomeDate
                      ? `ครั้งถัดไป ${formatDate(preview.nextIncomeDate)} · ตรวจเงินเข้าจากรายการประเภทเงินเดือนที่รวมครบยอดในช่วง 7 วันก่อน–หลังวันรับเงินเท่านั้น`
                      : "เลื่อนไปเดือนถัดไปเองทุกเดือน ไม่ต้องแก้มือ"}
                  </p>
                </>
              ) : (
                <>
                  <DatePicker
                    id="next-income-date"
                    value={nextIncomeDate}
                    onChange={setNextIncomeDate}
                    aria-invalid={!!errors.nextIncomeDate}
                    aria-describedby={errors.nextIncomeDate ? "next-income-date-error" : undefined}
                  />
                  {errors.nextIncomeDate ? (
                    <p id="next-income-date-error" className="text-xs text-destructive">
                      {errors.nextIncomeDate}
                    </p>
                  ) : null}
                </>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="next-income-amount">
                จำนวนรายรับครั้งถัดไป
              </Label>
              <Input
                id="next-income-amount"
                type="number"
                step="0.01"
                min="0.01"
                inputMode="decimal"
                placeholder="0.00 (ไม่บังคับ)"
                value={nextIncomeAmount}
                onChange={(event) =>
                  setNextIncomeAmount(event.target.value)
                }
                aria-invalid={!!errors.nextIncomeAmount}
                aria-describedby={errors.nextIncomeAmount ? "next-income-amount-error" : undefined}
              />
              {errors.nextIncomeAmount ? (
                <p id="next-income-amount-error" className="text-xs text-destructive">
                  {errors.nextIncomeAmount}
                </p>
              ) : null}
            </div>
          </div>

          <div className="flex justify-end">
            <Button type="submit" disabled={saving || savingBalance}>
              {saving ? "กำลังบันทึก…" : "บันทึก"}
            </Button>
          </div>
        </form>
      </SettingsSection>

      {/* Breakdown — from the shared pure function */}
      <section
        aria-labelledby="safe-to-spend-breakdown-title"
        className="space-y-4 rounded-lg bg-muted/50 p-4"
      >
        <div>
          <h3 id="safe-to-spend-breakdown-title" className="text-label-md">
            ผลการคำนวณ
          </h3>
          <p className="mt-1 text-sm text-muted-foreground">
            สูตร: เงินปัจจุบัน − บิลค้างและบิลที่กำลังจะถึง
            − เงินสำรอง − เงินออมตามแผน · เป็นค่าประมาณ ไม่ใช่ยอดเงินจริงจากบัญชีธนาคาร
          </p>
        </div>
        {preview?.balanceReviewCount ? <p className="text-sm text-warning-strong">มี {preview.balanceReviewCount} รายการต้องตรวจจุดตัดยอด <Link href="/balance-review" className="underline">ตรวจรายการก่อนคำนวณยอดใช้ได้</Link></p> : preview ? (
          <div className="space-y-2">
            <Row label="ยอดเงินโดยประมาณตอนนี้" amount={preview.liveBalance} />
            <Row
              label="บิลค้างและบิลถึงรอบรับเงินถัดไป/สิ้นเดือน"
              amount={preview.upcomingBills}
              sign="−"
              tone="text-danger-strong"
            />
            <Row
              label="เงินสำรองขั้นต่ำ"
              amount={preview.safetyBuffer}
              sign="−"
              tone="text-danger-strong"
            />
            {preview.plannedSavings > 0 ? (
              <Row
                label="เงินออมตามแผน"
                amount={preview.plannedSavings}
                sign="−"
                tone="text-danger-strong"
              />
            ) : null}
            <div className="mt-2 flex items-center justify-between border-t pt-2">
              <span className="font-medium">ยอดใช้ได้อย่างปลอดภัย</span>
              <span
                className={`text-h6 tabular-nums ${
                  preview.safeToSpend < 0 ? "text-danger-strong" : ""
                }`}
              >
                {formatCurrency(preview.safeToSpend)}
              </span>
            </div>
            {preview.expectedIncome > 0 ? <p className="text-sm text-muted-foreground">คาดการณ์หลังรายรับเข้า {formatCurrency(preview.projectedAfterIncome ?? preview.safeToSpend + preview.expectedIncome)} · รายรับที่คาดไว้ยังไม่รวมในยอดใช้ได้ตอนนี้</p> : null}
            {preview.safeToSpend < 0 ? (
              <p className="text-sm text-danger-strong">
                ติดลบเพราะบิลที่ต้องจ่ายรวมเงินสำรองและเงินออมมากกว่าเงินที่มี
                ตอนนี้ —{" "}
                <Link
                  href="/expenses"
                  className="underline"
                >
                  ตรวจสอบรายจ่าย
                </Link>{" "}
                หรือแก้ไขข้อมูลในฟอร์ม
              </p>
            ) : null}
          </div>
        ) : (
          <EmptyState
            icon={<PiggyBank className="size-8 text-muted-foreground/60" />}
            title="กรอกตัวเลขในฟอร์มเพื่อดูผลการคำนวณ"
            description="ยอดใช้ได้อย่างปลอดภัยจะแสดงที่นี่และบนแดชบอร์ด"
          />
        )}
      </section>
    </>
  );
}

function Row({
  label,
  amount,
  sign = "",
  tone = "",
}: {
  label: string;
  amount: number;
  sign?: AmountSign;
  tone?: string;
}) {
  return (
    <div className="flex items-center justify-between text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className={`shrink-0 font-medium whitespace-nowrap tabular-nums ${tone}`}>
        <SignedAmount sign={sign} amount={amount} />
      </span>
    </div>
  );
}
