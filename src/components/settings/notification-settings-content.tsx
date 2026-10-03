"use client";

// Notification settings page (/settings/notifications) — the five
// MVP switches. Every toggle saves to Supabase IMMEDIATELY on change
// (no submit button): optimistic UI, per-toggle loading, a transient
// success indicator, and revert + error message when a save fails.

import { useEffect, useState } from "react";
import { Bell, CheckCircle2, TriangleAlert } from "lucide-react";
import Link from "next/link";

import { EmptyState } from "@/components/dashboard/recent-expenses";
import { PageHeader } from "@/components/layout/page-header";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import {
  getNotificationSettings,
  isNotificationSettingsError,
  updateNotificationSettings,
  type NotificationSettings,
  type NotificationToggleKey,
} from "@/lib/data/notification-settings";
import { describeError, isSupabaseConfigured } from "@/lib/supabase/client";

function settingsErrorMessage(error: unknown): string {
  if (isNotificationSettingsError(error)) {
    if (error.kind === "not_authenticated") {
      return "การใช้งานต้องเข้าสู่ระบบก่อน";
    }
    return error.message;
  }
  return describeError(error);
}

/** One row per notification type — label, description, switch. */
const TOGGLES: {
  key: NotificationToggleKey;
  title: string;
  description: string;
}[] = [
  {
    key: "dailySummaryEnabled",
    title: "สรุปรายวัน",
    description: "สรุปรายจ่ายของวันนี้และเดือนนี้ ส่งทุกวันเวลา 20:00 น.",
  },
  {
    key: "monthlySummaryEnabled",
    title: "สรุปรายเดือน",
    description: "สรุปรายรับ-รายจ่ายของเดือนที่ผ่านมา ส่งวันที่ 1 ของเดือนถัดไป เวลา 09:00 น.",
  },
  {
    key: "billReminderEnabled",
    title: "แจ้งเตือนบิล",
    description: "แจ้งเตือนก่อนบิลประจำครบกำหนด 3 วัน พร้อมจำนวนเงินและวันครบกำหนด",
  },
  {
    key: "budgetWarningEnabled",
    title: "แจ้งเตือนเกินงบ",
    description: "แจ้งเตือนเมื่อใช้งบของหมวดหมู่ถึง 80% หรือเกินงบในเดือนนั้น",
  },
  {
    key: "pendingReceiptReminderEnabled",
    title: "แจ้งเตือนสลิปรอตรวจสอบ",
    description: "แจ้งเตือนเมื่อมีรายการจากสลิปที่รอตรวจสอบเกิน 24 ชั่วโมง",
  },
];

export function NotificationSettingsContent() {
  const [settings, setSettings] = useState<NotificationSettings | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [savingKey, setSavingKey] = useState<NotificationToggleKey | null>(null);
  // Saved indicator: a flag + a tick counter (no Date.now() in an
  // event handler — keeps the compiler's purity rule happy).
  const [justSaved, setJustSaved] = useState(false);
  const [savedTick, setSavedTick] = useState(0);
  const [saveError, setSaveError] = useState<string | null>(null);

  // Load the effective switches once. Without env config the proxy
  // never routes here, but the page stays honest if it does.
  useEffect(() => {
    if (!isSupabaseConfigured) return;
    let cancelled = false;
    getNotificationSettings()
      .then((loaded) => {
        if (!cancelled) setSettings(loaded);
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
    if (!justSaved) return;
    const timer = setTimeout(() => setJustSaved(false), 2500);
    return () => clearTimeout(timer);
  }, [justSaved, savedTick]);

  /** Toggle → save immediately; revert + show error on failure. */
  async function handleToggle(key: NotificationToggleKey, next: boolean) {
    if (!settings || savingKey !== null) return;

    const previous = settings[key];
    setSettings({ ...settings, [key]: next });
    setSavingKey(key);
    setSaveError(null);
    try {
      const saved = await updateNotificationSettings({ [key]: next });
      setSettings(saved);
      setJustSaved(true);
      setSavedTick((tick) => tick + 1);
    } catch (error) {
      // Put the switch back — the server state is the truth.
      setSettings((current) =>
        current ? { ...current, [key]: previous } : current
      );
      setSaveError(settingsErrorMessage(error));
    } finally {
      setSavingKey(null);
    }
  }

  return (
    <>
      <PageHeader
        title="การแจ้งเตือน"
        description="เลือกการแจ้งเตือนที่ต้องการรับทาง LINE — บันทึกทันทีที่เปลี่ยน"
      />

      <div className="mx-auto w-full max-w-3xl space-y-6">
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
        ) : settings === null ? (
          <Card>
            <CardContent className="space-y-3 py-8">
              <Skeleton className="mx-auto h-6 w-48" />
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
              <p className="text-center text-sm text-muted-foreground">
                กำลังโหลดการตั้งค่า…
              </p>
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardHeader>
              <CardTitle>การแจ้งเตือนผ่าน LINE</CardTitle>
              <CardDescription>
                การแจ้งเตือนส่งไปยังบัญชี LINE ที่เชื่อมต่ออยู่ — เชื่อมหรือจัดการการเชื่อมต่อได้ที่หน้า{" "}
                <Link
                  href="/settings/integrations"
                  className="text-primary underline"
                >
                  การเชื่อมต่อ
                </Link>
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-1">
              {saveError ? (
                <div
                  role="alert"
                  className="mb-3 flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive"
                >
                  <TriangleAlert className="mt-0.5 size-4 shrink-0" />
                  <span>{saveError}</span>
                </div>
              ) : null}
              {justSaved ? (
                <p className="mb-3 flex items-center gap-1 text-sm text-success-strong">
                  <CheckCircle2 className="size-4" />
                  บันทึกการตั้งค่าแล้ว
                </p>
              ) : null}

              {TOGGLES.map(({ key, title, description }) => (
                <div
                  key={key}
                  className="flex items-center justify-between gap-4 rounded-lg px-3 py-3 hover:bg-muted/50"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium">{title}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {description}
                    </p>
                  </div>
                  <Switch
                    checked={settings[key]}
                    onCheckedChange={(checked) => handleToggle(key, checked)}
                    disabled={savingKey !== null}
                    aria-label={title}
                  />
                </div>
              ))}

              <p className="mt-2 flex items-start gap-2 px-3 pb-1 text-xs text-muted-foreground">
                <Bell className="mt-0.5 size-3.5 shrink-0" />
                ปิดทุกการแจ้งเตือนได้ตลอดเวลา — ระบบส่งข้อความหาคุณเท่านั้น
                และไม่ส่งข้อมูลละเอียดเกินจำเป็นในข้อความแจ้งเตือน
              </p>
            </CardContent>
          </Card>
        )}
      </div>
    </>
  );
}
