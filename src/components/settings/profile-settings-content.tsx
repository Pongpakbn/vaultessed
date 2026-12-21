"use client";

// /settings: the signed-in account (with logout) and the editable display
// name, stored per user when signed in and in the local mock in demo mode.

import { displayEmail } from "@/lib/user-email";
import { useState, type FormEvent } from "react";

import { ProfileAvatar } from "@/components/layout/profile-avatar";
import { ProfileManager } from "@/components/layout/profile-manager";
import { useAuth } from "@/components/providers/auth-provider";
import { useFinance } from "@/components/providers/finance-provider";
import { SettingsSection } from "@/components/settings/settings-section";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@pongpakbn/ui";
import { notify } from "@/lib/notify";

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
  const shownEmail = displayEmail(user?.email);

  const [displayName, setDisplayName] = useState(profile.displayName);
  const [nameError, setNameError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [manageOpen, setManageOpen] = useState(false);

  async function handleSaveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;

    if (!displayName.trim()) {
      setNameError("กรุณาระบุชื่อที่ต้องการแสดง");
      return;
    }
    setNameError(null);

    setSaving(true);
    try {
      await updateProfile({ displayName: displayName.trim() });
      notify.success("บันทึกชื่อที่แสดงแล้ว");
    } catch (error) {
      setNameError(error instanceof Error ? error.message : "บันทึกไม่สำเร็จ กรุณาลองใหม่");
      notify.error(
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
        <div>
          {user ? (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
              <ProfileAvatar avatar={user.avatar} name={profile.displayName} className="size-12" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">
                  {profile.username
                    ? `ชื่อผู้ใช้: ${profile.username}`
                    : (shownEmail ?? "ไม่ทราบอีเมล")}
                </p>
                {profile.username && shownEmail ? (
                  <p className="mt-0.5 truncate text-xs text-text-secondary">
                    อีเมล: {shownEmail}
                  </p>
                ) : null}
                <p className="mt-1 text-xs text-text-secondary">
                  ชื่อและรูปแมวเหมือนกันทุกโปรเจกต์ ใช้บัญชี Workspace เดียวกัน
                </p>
              </div>
              <Button type="button" variant="outline" onClick={() => setManageOpen(true)}>จัดการโปรไฟล์</Button>
              <ProfileManager open={manageOpen} onOpenChange={setManageOpen} user={user} />
            </div>
          ) : (
            <p className="text-sm text-text-secondary">
              สมัครสมาชิกหรือเข้าสู่ระบบเพื่อบันทึกข้อมูลจริง
              {/* Route handlers that redirect off-site: they need a full navigation, not <Link>. */}
              {/* eslint-disable @next/next/no-html-link-for-pages */}
              <a href="/auth/login?next=/settings" className="ml-2 inline-flex min-h-11 items-center text-text-brand underline">เข้าสู่ระบบ</a>
              <a href="/auth/login" className="ml-2 inline-flex min-h-11 items-center text-text-brand underline">สมัครสมาชิก</a>
              {/* eslint-enable @next/next/no-html-link-for-pages */}
            </p>
          )}
        </div>
      </SettingsSection>

      {user ? null : (
      <SettingsSection
        title="โปรไฟล์"
        description={`ชื่อที่แสดงบนแดชบอร์ด${user ? "" : " (โหมดทดลอง)"}`}
      >
        <form
          onSubmit={handleSaveProfile}
          className="flex flex-col gap-3 sm:flex-row sm:items-end"
          noValidate
        >
          <Field label="ชื่อที่แสดง" id="display-name" required error={nameError || undefined} className="flex-1">
            <Input value={displayName} onChange={(event) => setDisplayName(event.target.value)} />
          </Field>
          <Button type="submit" disabled={saving}>
            {saving ? "กำลังบันทึก…" : "บันทึก"}
          </Button>
        </form>
      </SettingsSection>
      )}
    </>
  );
}
