"use client";

// /settings: the signed-in account (with logout) and the editable display
// name, stored per user when signed in and in the local mock in demo mode.

import { useEffect, useState, type FormEvent } from "react";
import { Check, TriangleAlert } from "lucide-react";

import { LogoutButton } from "@/components/auth/LogoutButton";
import { useAuth } from "@/components/providers/auth-provider";
import { useFinance } from "@/components/providers/finance-provider";
import { SettingsSection } from "@/components/settings/settings-section";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function ProfileSettingsContent() {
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

    if (!displayName.trim()) {
      setNameError("กรุณาระบุชื่อที่ต้องการแสดง");
      return;
    }
    setNameError(null);

    setSaving(true);
    setSaveError(null);
    try {
      await updateProfile({ displayName: displayName.trim() });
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
      <SettingsSection
        title="บัญชี"
        description={
          user
            ? "บัญชี Supabase ที่ใช้อยู่ในปัจจุบัน"
            : "ยังไม่ได้เข้าสู่ระบบ — ข้อมูลที่แก้ไขจะเป็นการสาธิตเท่านั้น"
        }
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          {user ? (
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">
                {profile.username
                  ? `ชื่อผู้ใช้: ${profile.username}`
                  : (user.email ?? "ไม่ทราบอีเมล")}
              </p>
              {profile.username && user.email ? (
                <p className="mt-0.5 truncate text-xs text-muted-foreground">
                  อีเมล: {user.email}
                </p>
              ) : null}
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
        </div>
      </SettingsSection>

      <SettingsSection
        title="โปรไฟล์"
        description={`ชื่อที่แสดงบนแดชบอร์ดและในข้อความ LINE${user ? "" : " (โหมดทดลอง)"}`}
      >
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
              aria-describedby={nameError ? "display-name-error" : undefined}
            />
            {nameError ? (
              <p id="display-name-error" className="text-xs text-destructive">{nameError}</p>
            ) : null}
          </div>
          <Button type="submit" disabled={saving}>
            {saving ? "กำลังบันทึก…" : "บันทึก"}
          </Button>
        </form>
        {saveError ? (
          <p className="flex items-center gap-1 text-sm text-destructive">
            <TriangleAlert className="size-4" />
            {saveError}
          </p>
        ) : savedAt !== null ? (
          <p className="flex items-center gap-1 text-sm text-success-strong">
            <Check className="size-4" />
            บันทึกแล้ว
          </p>
        ) : null}
      </SettingsSection>
    </>
  );
}
