"use client";

// Settings page: account (signed-in user + logout), editable profile
// (display name / starting balance / currency — stored per user when
// signed in, local mock in demo mode), theme placeholder, system info.

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { Check, Monitor, Moon, Sun, TriangleAlert } from "lucide-react";

import { LogoutButton } from "@/components/auth/LogoutButton";
import { PageHeader } from "@/components/layout/page-header";
import { useAuth } from "@/components/providers/auth-provider";
import { useFinance } from "@/components/providers/finance-provider";
import { Badge } from "@/components/ui/badge";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";

const CURRENCY_OPTIONS = [
  { value: "THB", label: "THB — บาท (ไทย)" },
  { value: "USD", label: "USD — ดอลลาร์สหรัฐ" },
  { value: "EUR", label: "EUR — ยูโร" },
];

const THEME_OPTIONS = [
  { key: "light", label: "สว่าง", icon: Sun, enabled: true },
  { key: "dark", label: "มืด", icon: Moon, enabled: false },
  { key: "system", label: "ตามระบบ", icon: Monitor, enabled: false },
];

const FUTURE_FEATURES = [
  "อ่านสลิปด้วย OCR",
  "ซิงก์รายรับ บิลประจำ และงบประมาณกับฐานข้อมูล",
];

export function SettingsContent() {
  const { profile } = useFinance();
  // Remount the form when the real profile replaces the demo
  // fallback (different id) — the clean "reset state when the
  // identity changes", without a setState-in-effect sync.
  return <ProfileSettingsForm key={profile.id} />;
}

function ProfileSettingsForm() {
  const { profile, updateProfile } = useFinance();
  const { user } = useAuth();

  const [displayName, setDisplayName] = useState(profile.displayName);
  const [nameError, setNameError] = useState<string | null>(null);
  const [startingBalance, setStartingBalance] = useState(
    String(profile.startingBalance)
  );
  const [balanceError, setBalanceError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [savedTick, setSavedTick] = useState(0);

  // Show "บันทึกแล้ว" briefly after each successful save.
  useEffect(() => {
    if (savedAt === null) return;
    const timer = setTimeout(() => setSavedAt(null), 2000);
    return () => clearTimeout(timer);
  }, [savedAt, savedTick]);

  async function handleSaveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;

    const balance = Number(startingBalance);
    let valid = true;

    if (!displayName.trim()) {
      setNameError("กรุณาระบุชื่อที่ต้องการแสดง");
      valid = false;
    } else {
      setNameError(null);
    }
    if (
      !startingBalance.trim() ||
      Number.isNaN(balance) ||
      balance < 0
    ) {
      setBalanceError("กรุณาระบุยอดเงินต้นเป็นตัวเลขตั้งแต่ 0 ขึ้นไป");
      valid = false;
    } else {
      setBalanceError(null);
    }
    if (!valid) return;

    setSaving(true);
    setSaveError(null);
    try {
      await updateProfile({
        displayName: displayName.trim(),
        startingBalance: balance,
      });
      setSavedAt(Date.now());
      setSavedTick((tick) => tick + 1);
    } catch (error) {
      setSaveError(
        error instanceof Error
          ? `บันทึกไม่สำเร็จ: ${error.message}`
          : "บันทึกไม่สำเร็จ กรุณาลองอีกครั้ง"
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <PageHeader
        title="ตั้งค่า"
        description={
          user
            ? "โปรไฟล์ บัญชี และการตั้งค่าของระบบ"
            : "โปรไฟล์และการตั้งค่าของระบบ (โหมดทดลอง — ยังไม่ได้เข้าสู่ระบบ)"
        }
      />

      {/* Settings reads best narrow — centered with its own max-width. */}
      <div className="mx-auto w-full max-w-3xl space-y-6">
        {/* Account */}
        <Card>
          <CardHeader>
            <CardTitle>บัญชี</CardTitle>
            <CardDescription>
              {user
                ? "บัญชี Supabase ที่ใช้อยู่ในปัจจุบัน"
                : "ยังไม่ได้เข้าสู่ระบบ — ข้อมูลที่แก้ไขจะเป็นการสาธิตเท่านั้น"}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            {user ? (
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">
                  {user.email ?? "ไม่ทราบอีเมล"}
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  รหัสผู้ใช้: {user.id}
                </p>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                สมัครสมาชิกหรือเข้าสู่ระบบเพื่อบันทึกข้อมูลจริง
              </p>
            )}
            {user ? <LogoutButton /> : null}
          </CardContent>
        </Card>

        {/* Profile */}
        <Card>
          <CardHeader>
            <CardTitle>โปรไฟล์</CardTitle>
            <CardDescription>
              ชื่อและยอดเงินต้นใช้คำนวณยอดคงเหลือของทั้งระบบ
              {user ? "" : " (โหมดทดลอง)"}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={handleSaveProfile}
              className="flex flex-col gap-3 sm:flex-row sm:items-end"
              noValidate
            >
              <div className="flex-1 space-y-1.5">
                <Label htmlFor="display-name">
                  ชื่อที่แสดง <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="display-name"
                  value={displayName}
                  onChange={(event) => setDisplayName(event.target.value)}
                  aria-invalid={!!nameError}
                />
                {nameError ? (
                  <p className="text-xs text-destructive">{nameError}</p>
                ) : null}
              </div>
              <div className="w-full space-y-1.5 sm:w-44">
                <Label htmlFor="starting-balance">
                  ยอดเงินต้น <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="starting-balance"
                  type="number"
                  step="0.01"
                  min="0"
                  inputMode="decimal"
                  placeholder="0.00"
                  value={startingBalance}
                  onChange={(event) => setStartingBalance(event.target.value)}
                  aria-invalid={!!balanceError}
                />
                {balanceError ? (
                  <p className="text-xs text-destructive">{balanceError}</p>
                ) : null}
              </div>
              <Button type="submit" disabled={saving}>
                {saving ? "กำลังบันทึก…" : "บันทึก"}
              </Button>
            </form>
            {saveError ? (
              <p className="mt-2 flex items-center gap-1 text-sm text-destructive">
                <TriangleAlert className="size-4" />
                {saveError}
              </p>
            ) : savedAt !== null ? (
              <p className="mt-2 flex items-center gap-1 text-sm text-success-strong">
                <Check className="size-4" />
                บันทึกแล้ว
              </p>
            ) : null}
          </CardContent>
        </Card>

        {/* Financial settings (Safe to Spend) */}
        <Card>
          <CardHeader>
            <CardTitle>ข้อมูลการเงิน (Safe to Spend)</CardTitle>
            <CardDescription>
              ยอดเงินปัจจุบัน เงินสำรอง และรายรับครั้งถัดไป — ใช้คำนวณยอดที่ใช้ได้อย่างปลอดภัยบนแดชบอร์ด
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Link
              href="/settings/finance"
              className="text-sm font-medium text-primary hover:underline"
            >
              ตั้งค่าข้อมูลการเงิน →
            </Link>
          </CardContent>
        </Card>

        {/* Notifications (LINE push switches) */}
        <Card>
          <CardHeader>
            <CardTitle>การแจ้งเตือน</CardTitle>
            <CardDescription>
              สรุปรายวัน สรุปรายเดือน บิลใกล้ครบกำหนด และการแจ้งเตือนงบประมาณ ผ่าน LINE
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Link
              href="/settings/notifications"
              className="text-sm font-medium text-primary hover:underline"
            >
              จัดการการแจ้งเตือน →
            </Link>
          </CardContent>
        </Card>

        {/* Integrations (Discord account linking) */}
        <Card>
          <CardHeader>
            <CardTitle>การเชื่อมต่อ</CardTitle>
            <CardDescription>
              เชื่อมบัญชี Discord กับแดชบอร์ดเพื่อใช้คำสั่ง /expense ของบอท
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Link
              href="/settings/integrations"
              className="text-sm font-medium text-primary hover:underline"
            >
              จัดการการเชื่อมต่อ →
            </Link>
          </CardContent>
        </Card>

        {/* Currency */}
        <Card>
          <CardHeader>
            <CardTitle>สกุลเงิน</CardTitle>
            <CardDescription>
              หน้าเว็บยังแสดงจำนวนเงินเป็นบาท (฿) ในขั้นตอนนี้
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="max-w-xs space-y-1.5">
              <Label htmlFor="currency">สกุลเงินที่ตั้งไว้</Label>
              <Select
                value={profile.currency}
                onValueChange={(value) => {
                  // Fire-and-forget with an error log — the saved state
                  // indicator below reflects the stored row.
                  updateProfile({ currency: String(value) }).catch((error) =>
                    console.error("[settings] เปลี่ยนสกุลเงินไม่สำเร็จ:", error)
                  );
                }}
                items={CURRENCY_OPTIONS}
              >
                <SelectTrigger id="currency" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CURRENCY_OPTIONS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </CardContent>
        </Card>

        {/* Theme (placeholder) */}
        <Card>
          <CardHeader>
            <CardTitle>ธีม</CardTitle>
            <CardDescription>ธีมเพิ่มเติมจะพร้อมใช้งานในอนาคต</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {THEME_OPTIONS.map(({ key, label, icon: Icon, enabled }) => (
                <div
                  key={key}
                  className={
                    enabled
                      ? "flex items-center gap-3 rounded-lg border-2 border-primary bg-primary/5 p-3"
                      : "flex items-center gap-3 rounded-lg border p-3 opacity-60"
                  }
                  aria-disabled={!enabled}
                >
                  <Icon className="size-5 shrink-0 text-muted-foreground" />
                  <span className="flex-1 text-sm font-medium">{label}</span>
                  {enabled ? (
                    <Badge>ใช้งานอยู่</Badge>
                  ) : (
                    <Badge variant="outline">เร็ว ๆ นี้</Badge>
                  )}
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* System info */}
        <Card>
          <CardHeader>
            <CardTitle>เกี่ยวกับระบบ</CardTitle>
            <CardDescription>
              {user
                ? "รายจ่ายและโปรไฟล์บันทึกลง Supabase ตามบัญชีของคุณ — รายรับ บิล และงบประมาณยังเป็นตัวอย่างข้อมูล"
                : "ขั้นตอนนี้เป็น Frontend + Mock Data — ข้อมูลทั้งหมดเป็นข้อมูลสมมติ และไม่มีการบันทึกถาวร (รีเฟรชหน้าแล้วข้อมูลจะกลับเป็นค่าเริ่มต้น)"}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <p className="mb-2 text-sm font-medium">ฟีเจอร์ที่จะเพิ่มในอนาคต</p>
            <ul className="space-y-2">
              {FUTURE_FEATURES.map((feature) => (
                <li
                  key={feature}
                  className="flex items-center justify-between gap-2 text-sm"
                >
                  <span className="text-muted-foreground">{feature}</span>
                  <Badge variant="outline">ยังไม่เปิดใช้งาน</Badge>
                </li>
              ))}
            </ul>
            <Separator className="my-4" />
            <p className="text-xs text-muted-foreground">
              finance-dashboard v0.1.0 — Next.js + TypeScript + Tailwind CSS +
              shadcn/ui
            </p>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
