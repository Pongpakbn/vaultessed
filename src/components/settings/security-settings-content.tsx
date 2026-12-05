"use client";

// /settings/security: the password lives in the Workspace account (one password for every project), so this page links
// there, and keeps the delete-account danger zone. Without a session (demo mode) the link explains how to sign in.

import { useAuth } from "@/components/providers/auth-provider";
import { DeleteAccountSection } from "@/components/settings/delete-account-section";
import { SettingsSection } from "@/components/settings/settings-section";

export function SecuritySettingsContent() {
  const { ready, user } = useAuth();

  return (
    <>
      <SettingsSection
        title="เปลี่ยนรหัสผ่าน"
        description={
          ready && !user
            ? "โหมดทดลองยังไม่ได้เข้าสู่ระบบ จึงยังเปลี่ยนรหัสผ่านไม่ได้ เข้าสู่ระบบก่อนแล้วกลับมาที่หน้านี้"
            : "รหัสผ่านเป็นของบัญชี Workspace ใช้ร่วมกันทุกโปรเจกต์ เปลี่ยนได้ที่หน้าบัญชีของ Workspace"
        }
      >
        {/* Route handlers that redirect off-site: they need a full navigation, not <Link>. */}
        {/* eslint-disable @next/next/no-html-link-for-pages */}
        {ready && !user ? (
          <a href="/auth/login" className="inline-flex min-h-11 items-center text-sm text-text-brand underline">เข้าสู่ระบบเพื่อจัดการความปลอดภัย</a>
        ) : (
          <a href="/auth/account" className="inline-flex min-h-11 items-center text-sm text-text-brand underline">เปิดหน้าบัญชี Workspace เพื่อเปลี่ยนรหัสผ่าน</a>
        )}
        {/* eslint-enable @next/next/no-html-link-for-pages */}
      </SettingsSection>
      {user?.email ? <DeleteAccountSection email={user.email} /> : null}
    </>
  );
}
