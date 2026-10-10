"use client";

// Financial settings page (/settings/finance) — the manual inputs of
// safe-to-spend. The breakdown is computed by the shared pure function
// @/lib/finance/safe-to-spend (never inline in a component), using the
// user's real bills and transactions. The balance field opens on the
// LIVE balance (stated balance adjusted by later transactions), so
// saving it unchanged restates the same number as of now.

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { CheckCircle2, PiggyBank, TriangleAlert } from "lucide-react";
import Link from "next/link";

import { EmptyState } from "@/components/shared/empty-state";
import { SignedAmount } from "@/components/shared/signed-amount";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import {
  loadFinanceSnapshot,
  type FinanceSnapshot,
} from "@/lib/data/dashboard-core";
import {
  isFinancialSettingsError,
  upsertFinancialSettings,
} from "@/lib/data/financial-settings";
import { toBangkokISODate } from "@/lib/finance-calc";
import { calculateSafeToSpend } from "@/lib/finance/safe-to-spend";
import { formatCurrency, formatDate, type AmountSign } from "@/lib/format";
import {
  describeError,
  getSupabaseBrowserClient,
  isSupabaseConfigured,
} from "@/lib/supabase/client";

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
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [errors, setErrors] = useState<FormErrors>({});

  const [currentBalance, setCurrentBalance] = useState("");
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

  // Auto-hide the saved indicator.
  useEffect(() => {
    if (savedAt === null) return;
    const timer = setTimeout(() => setSavedAt(null), 2500);
    return () => clearTimeout(timer);
  }, [savedAt]);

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
      currentBalance: balance,
      balanceAsOf: now.toISOString(),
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
    if (saving) return;
    setSaveError(null);

    const balance = Number(currentBalance);
    const buffer = Number(safetyBuffer);
    const savings = plannedSavings.trim() ? Number(plannedSavings) : 0;
    const incomeAmount = nextIncomeAmount.trim()
      ? Number(nextIncomeAmount)
      : null;
    const day = incomeDay.trim() ? Number(incomeDay) : null;

    const nextErrors: FormErrors = {};
    if (!currentBalance.trim() || Number.isNaN(balance)) {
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
      const settings = await upsertFinancialSettings({
        currentBalance: balance,
        safetyBuffer: buffer,
        plannedSavings: savings,
        incomeDay: incomeMode === "monthly" ? day : null,
        nextIncomeDate: incomeMode === "once" ? nextIncomeDate || null : null,
        nextIncomeAmount: incomeAmount,
      });
      setLoaded((prev) => (prev ? { ...prev, financialSettings: settings } : prev));
      setSavedAt(Date.now());
    } catch (error) {
      setSaveError(settingsErrorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <PageHeader
        title="ตั้งค่าการเงิน"
        description="ข้อมูลสำหรับคำนวณยอดที่ใช้ได้อย่างปลอดภัย (Safe to Spend) — กรอกเอง ไม่มีการเชื่อมต่อบัญชีธนาคาร"
      />

      <div className="mx-auto w-full max-w-6xl space-y-6">
        {loadError ? (
          <Card>
            <CardContent>
              <EmptyState
                icon={<TriangleAlert className="size-8 text-destructive/70" />}
                title="โหลดข้อมูลไม่สำเร็จ"
                description={loadError}
              />
            </CardContent>
          </Card>
        ) : loaded === null ? (
          <Card>
            <CardContent className="space-y-3 py-8">
              <Skeleton className="mx-auto h-6 w-48" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <p className="text-center text-sm text-muted-foreground">
                กำลังโหลดการตั้งค่า…
              </p>
            </CardContent>
          </Card>
        ) : (
          <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <Card>
              <CardHeader>
                <CardTitle>ข้อมูลการเงินของคุณ</CardTitle>
                <CardDescription>
                  {loaded.financialSettings
                    ? "แก้ไขข้อมูลแล้วกดบันทึก — ยอดใช้ได้อย่างปลอดภัยบนแดชบอร์ดจะอัปเดตตาม"
                    : "ยังไม่เคยตั้งค่า — กรอกข้อมูลเบื้องต้นเพื่อเริ่มใช้งาน"}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleSave} className="space-y-4" noValidate>
                  {saveError ? (
                    <div
                      role="alert"
                      className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive"
                    >
                      <TriangleAlert className="mt-0.5 size-4 shrink-0" />
                      <span>{saveError}</span>
                    </div>
                  ) : null}
                  {savedAt !== null ? (
                    <p className="flex items-center gap-1 text-sm text-success-strong">
                      <CheckCircle2 className="size-4" />
                      บันทึกเรียบร้อย
                    </p>
                  ) : null}

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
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
                      {loaded.financialSettings ? (
                        <p id="current-balance-hint" className="text-xs text-muted-foreground">
                          ประมาณจากยอดที่บันทึกเมื่อ{" "}
                          {formatDate(toBangkokISODate(new Date(loaded.financialSettings.balanceAsOf)))}{" "}
                          หักรายจ่ายและบวกรายรับที่บันทึกหลังจากนั้น
                          แก้ให้ตรงกับยอดในบัญชีจริงได้
                        </p>
                      ) : null}
                    </div>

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

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <Label htmlFor={incomeMode === "monthly" ? "income-day" : "next-income-date"}>
                          {incomeMode === "monthly"
                            ? "รับเงินทุกเดือน วันที่"
                            : "วันที่รายรับครั้งถัดไป"}
                        </Label>
                        <div role="group" aria-label="รอบรับเงิน" className="flex gap-1">
                          {(["monthly", "once"] as const).map((mode) => (
                            <Button
                              key={mode}
                              type="button"
                              size="xs"
                              variant={incomeMode === mode ? "secondary" : "ghost"}
                              aria-pressed={incomeMode === mode}
                              onClick={() => setIncomeMode(mode)}
                            >
                              {mode === "monthly" ? "ทุกเดือน" : "ระบุวันที่"}
                            </Button>
                          ))}
                        </div>
                      </div>
                      {incomeMode === "monthly" ? (
                        <>
                          <Input
                            id="income-day"
                            type="number"
                            min="1"
                            max="31"
                            step="1"
                            inputMode="numeric"
                            placeholder="เช่น 25"
                            value={incomeDay}
                            onChange={(event) => setIncomeDay(event.target.value)}
                            aria-invalid={!!errors.incomeDay}
                            aria-describedby={errors.incomeDay ? "income-day-error income-day-hint" : "income-day-hint"}
                          />
                          {errors.incomeDay ? (
                            <p id="income-day-error" className="text-xs text-destructive">{errors.incomeDay}</p>
                          ) : null}
                          <p id="income-day-hint" className="text-xs text-muted-foreground">
                            {preview?.nextIncomeDate
                              ? `ครั้งถัดไป ${formatDate(preview.nextIncomeDate)} · เลื่อนไปเดือนถัดไปเองเมื่อผ่านวันนั้นหรือบันทึกรายรับแล้ว`
                              : "เลื่อนไปเดือนถัดไปเองทุกเดือน ไม่ต้องแก้มือ"}
                          </p>
                        </>
                      ) : (
                        <>
                          <Input
                            id="next-income-date"
                            type="date"
                            value={nextIncomeDate}
                            onChange={(event) => setNextIncomeDate(event.target.value)}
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
                    <Button type="submit" disabled={saving}>
                      {saving ? "กำลังบันทึก…" : "บันทึก"}
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>

            {/* Breakdown — from the shared pure function */}
            <Card className="lg:sticky lg:top-8">
              <CardHeader>
                <CardTitle>ผลการคำนวณ</CardTitle>
                <CardDescription>
                  สูตร: เงินปัจจุบัน + รายรับที่คาดว่าจะเข้า − บิลที่กำลังจะถึง
                  − เงินสำรอง − เงินออมตามแผน · เป็นค่าประมาณ ไม่ใช่ยอดเงินจริงจากบัญชีธนาคาร
                </CardDescription>
              </CardHeader>
              <CardContent>
                {preview ? (
                  <div className="space-y-2">
                    <Row label="ยอดเงินปัจจุบัน" amount={preview.currentBalance} />
                    <Row
                      label="รายรับที่คาดว่าจะเข้า"
                      amount={preview.expectedIncome}
                      sign="+"
                      tone="text-success-strong"
                    />
                    <Row
                      label="บิลที่กำลังจะถึง (ก่อนรายรับถัดไป/สิ้นเดือน)"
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
                    {preview.safeToSpend < 0 ? (
                      <p className="text-sm text-danger-strong">
                        ติดลบเพราะบิลที่ต้องจ่ายรวมเงินสำรองและเงินออมมากกว่าเงินที่มี
                        และรายรับที่คาดว่าจะเข้า —{" "}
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
              </CardContent>
            </Card>
          </div>
        )}
      </div>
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
      <span className={`font-medium tabular-nums ${tone}`}>
        <SignedAmount sign={sign} amount={amount} />
      </span>
    </div>
  );
}
