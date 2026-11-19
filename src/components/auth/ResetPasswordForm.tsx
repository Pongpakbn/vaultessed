"use client";

// Sets a new password for the session the reset link created
// (/auth/callback exchanged the emailed code). Without that session the
// link was expired or opened in another browser, so the form points
// back to /forgot-password instead.

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { AuthCard } from "@/components/auth/AuthCard";
import { DatabaseUnavailable } from "@/components/shared/database-unavailable";
import { FieldError } from "@/components/auth/field-error";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  authErrorMessage,
  MIN_PASSWORD_LENGTH,
  PASSWORD_MISMATCH_MESSAGE,
  PASSWORD_TOO_SHORT_MESSAGE,
} from "@/lib/auth";
import { notify } from "@/lib/notify";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type SessionState = "checking" | "ready" | "missing";

export function ResetPasswordForm() {
  const router = useRouter();
  const supabase = getSupabaseBrowserClient();
  const [session, setSession] = useState<SessionState>("checking");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<{ password?: string; confirm?: string }>({});

  useEffect(() => {
    if (!supabase) return;
    let cancelled = false;
    void supabase.auth.getSession().then(({ data }) => {
      if (!cancelled) setSession(data.session ? "ready" : "missing");
    });
    return () => {
      cancelled = true;
    };
  }, [supabase]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting || !supabase) return;

    const nextErrors: { password?: string; confirm?: string } = {};
    if (password.length < MIN_PASSWORD_LENGTH) nextErrors.password = PASSWORD_TOO_SHORT_MESSAGE;
    if (password !== confirm) nextErrors.confirm = PASSWORD_MISMATCH_MESSAGE;
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSubmitting(true);
    try {
    const { error: updateError } = await supabase.auth.updateUser({ password });
    if (updateError) {
      notify.error(authErrorMessage(updateError));
      return;
    }
    router.replace("/");
    router.refresh();
    } catch { notify.error("บันทึกรหัสผ่านไม่สำเร็จ กรุณาตรวจการเชื่อมต่อแล้วลองใหม่"); }
    finally { setSubmitting(false); }
  }

  if (!supabase) return <AuthCard title="ยังตั้งรหัสผ่านไม่ได้" description="เว็บนี้ยังไม่พร้อมเชื่อมต่อข้อมูลจริง"><DatabaseUnavailable /></AuthCard>;
  if (session === "missing") {
    return (
      <AuthCard
        title="ลิงก์ใช้ไม่ได้แล้ว"
        description="ลิงก์ตั้งรหัสผ่านหมดอายุ หรือเปิดคนละเบราว์เซอร์กับที่ขอไว้"
        footer={
          <Link href="/forgot-password" className="font-medium text-text-link hover:underline">
            ขอลิงก์ใหม่
          </Link>
        }
      >
        <p className="text-sm text-text-secondary">
          ขอลิงก์ใหม่แล้วเปิดจากอีเมลในเบราว์เซอร์เดียวกัน
        </p>
      </AuthCard>
    );
  }

  return (
    <AuthCard title="ตั้งรหัสผ่านใหม่" description="รหัสผ่านใหม่ต้องยาวอย่างน้อย 8 ตัวอักษร">
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div className="space-y-1.5">
          <Label htmlFor="reset-password">รหัสผ่านใหม่</Label>
          <Input
            id="reset-password"
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            aria-invalid={!!errors.password}
            aria-describedby={errors.password ? "reset-password-error" : undefined}
          />
          <FieldError id="reset-password-error" message={errors.password} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="reset-password-confirm">ยืนยันรหัสผ่านใหม่</Label>
          <Input
            id="reset-password-confirm"
            type="password"
            autoComplete="new-password"
            value={confirm}
            onChange={(event) => setConfirm(event.target.value)}
            aria-invalid={!!errors.confirm}
            aria-describedby={errors.confirm ? "reset-password-confirm-error" : undefined}
          />
          <FieldError id="reset-password-confirm-error" message={errors.confirm} />
        </div>

        <Button
          type="submit"
          className="w-full"
          disabled={submitting || session === "checking"}
        >
          {submitting ? "กำลังบันทึก…" : "บันทึกรหัสผ่านใหม่"}
        </Button>
      </form>
    </AuthCard>
  );
}
