"use client";

// Email + password registration. The profile row is created by the
// database trigger (003_profiles_for_auth.sql) using the display_name
// sent here via signUp options.data.

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { MailCheck, TriangleAlert } from "lucide-react";

import { AuthCard } from "@/components/auth/AuthCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authErrorMessage } from "@/lib/auth";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type FormErrors = {
  displayName?: string;
  email?: string;
  password?: string;
  confirmPassword?: string;
};

export function RegisterForm() {
  const router = useRouter();
  const supabase = getSupabaseBrowserClient();

  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [errors, setErrors] = useState<FormErrors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  /** True after a successful signup that still needs email confirmation. */
  const [awaitingConfirmation, setAwaitingConfirmation] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    setServerError(null);

    if (!supabase) {
      setServerError(
        "ยังไม่ได้ตั้งค่าการเชื่อมต่อ Supabase — กรุณากรอก NEXT_PUBLIC_SUPABASE_URL และ NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ใน .env.local ก่อนใช้ระบบสมาชิก"
      );
      return;
    }

    // Client-side validation — the clearest messages closest to the
    // field they belong to.
    const nextErrors: FormErrors = {};
    if (!displayName.trim()) {
      nextErrors.displayName = "กรุณาระบุชื่อที่ต้องการแสดง";
    }
    if (!email.trim() || !email.includes("@")) {
      nextErrors.email = "กรุณากรอกอีเมลที่ถูกต้อง";
    }
    if (password.length < 8) {
      nextErrors.password = "รหัสผ่านต้องมีความยาวอย่างน้อย 8 ตัวอักษร";
    }
    if (confirmPassword !== password || !confirmPassword) {
      nextErrors.confirmPassword = "รหัสผ่านทั้งสองช่องไม่ตรงกัน";
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSubmitting(true);
    const { data, error: authError } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        // Read by the on_auth_user_created trigger → profiles.display_name
        data: { display_name: displayName.trim() },
      },
    });
    setSubmitting(false);

    if (authError) {
      setServerError(authErrorMessage(authError));
      return;
    }

    if (data.session) {
      // Signed in immediately (email confirmation disabled) — the
      // profile row was created by the trigger.
      router.replace("/");
      router.refresh();
      return;
    }

    // A user exists but no session: email confirmation is required.
    setAwaitingConfirmation(true);
  }

  if (awaitingConfirmation) {
    return (
      <AuthCard
        title="ตรวจสอบอีเมล"
        description="เราได้ส่งลิงก์ยืนยันบัญชีไปที่อีเมลของคุณแล้ว"
        footer={
          <>
            ยืนยันแล้ว?{" "}
            <Link href="/login" className="font-medium text-primary hover:underline">
              เข้าสู่ระบบ
            </Link>
          </>
        }
      >
        <div className="flex flex-col items-center gap-2 py-4 text-center">
          <MailCheck className="size-10 text-success/70" />
          <p className="text-sm text-muted-foreground">
            กรุณาคลิกลิงก์ในอีเมล <span className="font-medium text-foreground">{email}</span>{" "}
            เพื่อยืนยันบัญชี แล้วกลับมาเข้าสู่ระบบ
          </p>
        </div>
      </AuthCard>
    );
  }

  return (
    <AuthCard
      title="สมัครสมาชิก"
      description="สร้างบัญชีเพื่อเริ่มบันทึกรายรับรายจ่ายของคุณ"
      footer={
        <>
          มีบัญชีอยู่แล้ว?{" "}
          <Link href="/login" className="font-medium text-primary hover:underline">
            เข้าสู่ระบบ
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {serverError ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive"
          >
            <TriangleAlert className="mt-0.5 size-4 shrink-0" />
            <span>{serverError}</span>
          </div>
        ) : null}

        <div className="space-y-1.5">
          <Label htmlFor="register-name">
            ชื่อที่แสดง <span className="text-destructive">*</span>
          </Label>
          <Input
            id="register-name"
            autoComplete="name"
            placeholder="เช่น แม็กซ์"
            value={displayName}
            onChange={(event) => setDisplayName(event.target.value)}
            aria-invalid={!!errors.displayName}
            aria-describedby={errors.displayName ? "register-name-error" : undefined}
          />
          {errors.displayName ? (
            <p id="register-name-error" className="text-xs text-destructive">{errors.displayName}</p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="register-email">
            อีเมล <span className="text-destructive">*</span>
          </Label>
          <Input
            id="register-email"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            aria-invalid={!!errors.email}
            aria-describedby={errors.email ? "register-email-error" : undefined}
          />
          {errors.email ? (
            <p id="register-email-error" className="text-xs text-destructive">{errors.email}</p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="register-password">
            รหัสผ่าน <span className="text-destructive">*</span>
          </Label>
          <Input
            id="register-password"
            type="password"
            autoComplete="new-password"
            placeholder="อย่างน้อย 8 ตัวอักษร"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            aria-invalid={!!errors.password}
            aria-describedby={errors.password ? "register-password-error" : undefined}
          />
          {errors.password ? (
            <p id="register-password-error" className="text-xs text-destructive">{errors.password}</p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="register-confirm">
            ยืนยันรหัสผ่าน <span className="text-destructive">*</span>
          </Label>
          <Input
            id="register-confirm"
            type="password"
            autoComplete="new-password"
            placeholder="พิมพ์รหัสผ่านซ้ำ"
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
            aria-invalid={!!errors.confirmPassword}
            aria-describedby={errors.confirmPassword ? "register-confirm-error" : undefined}
          />
          {errors.confirmPassword ? (
            <p id="register-confirm-error" className="text-xs text-destructive">{errors.confirmPassword}</p>
          ) : null}
        </div>

        <Button type="submit" className="w-full" disabled={submitting}>
          {submitting ? "กำลังสมัครสมาชิก…" : "สมัครสมาชิก"}
        </Button>
      </form>
    </AuthCard>
  );
}
