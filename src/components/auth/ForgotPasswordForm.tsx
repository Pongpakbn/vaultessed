"use client";

// Asks Supabase to email a password-reset link. The link returns
// through /auth/callback (code exchange) to /reset-password. The same
// confirmation shows whether or not the email has an account, so the
// form never reveals who is registered.

import { MailIcon } from "@pongpakbn/icons";
import { useState, type FormEvent } from "react";
import Link from "next/link";

import { AuthCard } from "@/components/auth/AuthCard";
import { DatabaseUnavailable } from "@/components/shared/database-unavailable";
import { FieldError } from "@/components/auth/field-error";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authErrorMessage } from "@/lib/auth";
import { notify } from "@/lib/notify";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

export function ForgotPasswordForm() {
  const supabase = getSupabaseBrowserClient();
  const [email, setEmail] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [emailError, setEmailError] = useState<string | undefined>();

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;

    if (!supabase) {
      notify.error("ยังไม่ได้ตั้งค่าการเชื่อมต่อ Supabase");
      return;
    }
    const address = email.trim();
    if (!address) {
      setEmailError("กรุณากรอกอีเมล");
      return;
    }
    setEmailError(undefined);

    setSubmitting(true);
    try {
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(address, {
      redirectTo: `${window.location.origin}/auth/callback?next=/reset-password`,
    });

    if (resetError) {
      notify.error(authErrorMessage(resetError));
      return;
    }
    setSentTo(address);
    } catch { notify.error("ส่งลิงก์ไม่สำเร็จ กรุณาตรวจการเชื่อมต่อแล้วลองใหม่"); }
    finally { setSubmitting(false); }
  }

  return (
    <AuthCard
      title="ลืมรหัสผ่าน"
      description="กรอกอีเมลที่ใช้สมัคร (ไม่ใช่ชื่อผู้ใช้) ระบบจะส่งลิงก์สำหรับตั้งรหัสผ่านใหม่"
      footer={
        <Link href="/login" className="font-medium text-text-link hover:underline">
          กลับไปหน้าเข้าสู่ระบบ
        </Link>
      }
    >
      {sentTo ? (
        <div role="status" className="space-y-2 text-sm">
          <p className="flex items-center gap-2 font-medium">
            <MailIcon className="size-4 text-feedback-success-foreground" />
            ถ้ามีบัญชีของ {sentTo} ระบบส่งลิงก์ไปแล้ว
          </p>
          <p className="text-text-secondary">
            เปิดลิงก์ในอีเมลด้วยเบราว์เซอร์นี้ภายใน 1 ชั่วโมง ถ้าไม่เห็นให้ดูในโฟลเดอร์สแปม
          </p>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          {!supabase ? <DatabaseUnavailable /> : null}
          <fieldset disabled={!supabase || submitting} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="forgot-email">อีเมลที่ใช้สมัคร</Label>
            <Input
              id="forgot-email"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              aria-invalid={!!emailError}
              aria-describedby={emailError ? "forgot-email-error" : undefined}
            />
            <FieldError id="forgot-email-error" message={emailError} />
          </div>

          <Button type="submit" className="w-full" disabled={submitting}>
            {submitting ? "กำลังส่ง…" : "ส่งลิงก์ตั้งรหัสผ่านใหม่"}
          </Button>
          </fieldset>
        </form>
      )}
    </AuthCard>
  );
}
