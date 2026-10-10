"use client";

// Asks Supabase to email a password-reset link. The link returns
// through /auth/callback (code exchange) to /reset-password. The same
// confirmation shows whether or not the email has an account, so the
// form never reveals who is registered.

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { MailCheck, TriangleAlert } from "lucide-react";

import { AuthCard } from "@/components/auth/AuthCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authErrorMessage } from "@/lib/auth";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

export function ForgotPasswordForm() {
  const supabase = getSupabaseBrowserClient();
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    setError(null);

    if (!supabase) {
      setError("ยังไม่ได้ตั้งค่าการเชื่อมต่อ Supabase");
      return;
    }
    const address = email.trim();
    if (!address) {
      setError("กรุณากรอกอีเมล");
      return;
    }

    setSubmitting(true);
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(address, {
      redirectTo: `${window.location.origin}/auth/callback?next=/reset-password`,
    });
    setSubmitting(false);

    if (resetError) {
      setError(authErrorMessage(resetError));
      return;
    }
    setSentTo(address);
  }

  return (
    <AuthCard
      title="ลืมรหัสผ่าน"
      description="กรอกอีเมลที่ใช้สมัคร (ไม่ใช่ชื่อผู้ใช้) ระบบจะส่งลิงก์สำหรับตั้งรหัสผ่านใหม่"
      footer={
        <Link href="/login" className="font-medium text-primary hover:underline">
          กลับไปหน้าเข้าสู่ระบบ
        </Link>
      }
    >
      {sentTo ? (
        <div role="status" className="space-y-2 text-sm">
          <p className="flex items-center gap-2 font-medium">
            <MailCheck className="size-4 text-success-strong" />
            ถ้ามีบัญชีของ {sentTo} ระบบส่งลิงก์ไปแล้ว
          </p>
          <p className="text-muted-foreground">
            เปิดลิงก์ในอีเมลด้วยเบราว์เซอร์นี้ภายใน 1 ชั่วโมง ถ้าไม่เห็นให้ดูในโฟลเดอร์สแปม
          </p>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          {error ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive"
            >
              <TriangleAlert className="mt-0.5 size-4 shrink-0" />
              <span>{error}</span>
            </div>
          ) : null}

          <div className="space-y-1.5">
            <Label htmlFor="forgot-email">อีเมลที่ใช้สมัคร</Label>
            <Input
              id="forgot-email"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </div>

          <Button type="submit" className="w-full" disabled={submitting}>
            {submitting ? "กำลังส่ง…" : "ส่งลิงก์ตั้งรหัสผ่านใหม่"}
          </Button>
        </form>
      )}
    </AuthCard>
  );
}
