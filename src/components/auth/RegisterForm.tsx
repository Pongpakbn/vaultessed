"use client";

// Username + email + password registration through a server action,
// which checks the username is free before signUp. The profile row is
// created by the database trigger (030_profile_username.sql) from the
// display_name and username sent in signUp options.data.

import { MailIcon } from "@pongpakbn/icons";
import { useState, useTransition, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { AuthCard } from "@/components/auth/AuthCard";
import { DatabaseUnavailable } from "@/components/shared/database-unavailable";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authErrorMessage, validateRegistration, type RegistrationErrors } from "@/lib/auth";
import { registerAccount } from "@/lib/auth-actions";
import { notify } from "@/lib/notify";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

function focusInvalidField(errors: RegistrationErrors) {
  const fields = { username: "register-username", displayName: "register-name", email: "register-email", password: "register-password", confirmPassword: "register-confirm" };
  const key = (Object.keys(fields) as (keyof typeof fields)[]).find(field => errors[field]);
  if (key) requestAnimationFrame(() => document.getElementById(fields[key])?.focus());
}

export function RegisterForm() {
  const router = useRouter();
  const supabase = getSupabaseBrowserClient();

  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [errors, setErrors] = useState<RegistrationErrors>({});
  const [submitting, startSubmit] = useTransition();
  /** True after a successful signup that still needs email confirmation. */
  const [awaitingConfirmation, setAwaitingConfirmation] = useState(false);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;

    if (!supabase) {
      notify.error(
        "ยังไม่ได้ตั้งค่าการเชื่อมต่อ Supabase — กรุณากรอก NEXT_PUBLIC_SUPABASE_URL และ NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ใน .env.local ก่อนใช้ระบบสมาชิก"
      );
      return;
    }

    const form = { username, displayName, email, password, confirmPassword };
    const nextErrors = validateRegistration(form);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      focusInvalidField(nextErrors);
      return;
    }

    startSubmit(async () => {
      try {
        const result = await registerAccount(form);
        switch (result.status) {
          case "signed_in":
            router.replace("/");
            router.refresh();
            return;
          case "confirm_email":
            setAwaitingConfirmation(true);
            return;
          case "invalid":
            setErrors(result.fieldErrors);
            focusInvalidField(result.fieldErrors);
            return;
          case "error":
            notify.error(result.message);
            return;
        }
      } catch (actionError) {
        notify.error(authErrorMessage(actionError));
      }
    });
  }

  if (awaitingConfirmation) {
    return (
      <AuthCard
        title="ตรวจสอบอีเมล"
        description="เราได้ส่งลิงก์ยืนยันบัญชีไปที่อีเมลของคุณแล้ว"
        footer={
          <>
            ยืนยันแล้ว?{" "}
            <Link href="/login" className="font-medium text-text-link hover:underline">
              เข้าสู่ระบบ
            </Link>
          </>
        }
      >
        <div className="flex flex-col items-center gap-2 py-4 text-center">
          <MailIcon className="size-10 text-feedback-success-foreground/70" />
          <p className="text-sm text-text-secondary">
            กรุณาคลิกลิงก์ในอีเมล <span className="font-medium text-text-primary">{email}</span>{" "}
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
          <Link href="/login" className="font-medium text-text-link hover:underline">
            เข้าสู่ระบบ
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {!supabase ? <DatabaseUnavailable /> : null}
        <fieldset disabled={!supabase || submitting} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="register-username">
            ชื่อผู้ใช้ <span className="text-feedback-danger-foreground">*</span>
          </Label>
          <Input
            id="register-username"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="เช่น max.b"
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            aria-invalid={!!errors.username}
            aria-describedby={errors.username ? "register-username-error" : "register-username-hint"}
          />
          {errors.username ? (
            <p id="register-username-error" className="text-xs text-feedback-danger-foreground">{errors.username}</p>
          ) : (
            <p id="register-username-hint" className="text-xs text-text-secondary">
              ใช้เข้าสู่ระบบ 3–20 ตัว: a–z ตัวเลข _ และ .
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="register-name">
            ชื่อที่แสดง <span className="text-feedback-danger-foreground">*</span>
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
            <p id="register-name-error" className="text-xs text-feedback-danger-foreground">{errors.displayName}</p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="register-email">
            อีเมล <span className="text-feedback-danger-foreground">*</span>
          </Label>
          <Input
            id="register-email"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            aria-invalid={!!errors.email}
            aria-describedby={errors.email ? "register-email-error" : "register-email-hint"}
          />
          {errors.email ? (
            <p id="register-email-error" className="text-xs text-feedback-danger-foreground">{errors.email}</p>
          ) : (
            <p id="register-email-hint" className="text-xs text-text-secondary">
              ใช้ยืนยันบัญชีและรีเซ็ตรหัสผ่าน
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="register-password">
            รหัสผ่าน <span className="text-feedback-danger-foreground">*</span>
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
            <p id="register-password-error" className="text-xs text-feedback-danger-foreground">{errors.password}</p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="register-confirm">
            ยืนยันรหัสผ่าน <span className="text-feedback-danger-foreground">*</span>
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
            <p id="register-confirm-error" className="text-xs text-feedback-danger-foreground">{errors.confirmPassword}</p>
          ) : null}
        </div>

        <Button type="submit" className="w-full" disabled={submitting}>
          {submitting ? "กำลังสมัครสมาชิก…" : "สมัครสมาชิก"}
        </Button>
        </fieldset>
      </form>
    </AuthCard>
  );
}
