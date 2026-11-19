"use client";

// Username + password sign-in through a server action (the email
// lookup happens on the server). Never fakes a session: without
// Supabase credentials the form explains that login is unavailable
// instead of pretending to work.

import { useEffect, useState, useTransition, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";

import { AuthCard } from "@/components/auth/AuthCard";
import { FieldError } from "@/components/auth/field-error";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authErrorMessage, sanitizeNextPath } from "@/lib/auth";
import { signInWithUsername } from "@/lib/auth-actions";
import { notify } from "@/lib/notify";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = sanitizeNextPath(searchParams.get("next"));
  const supabase = getSupabaseBrowserClient();

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [submitError, setSubmitError] = useState("");
  const [submitting, startSubmit] = useTransition();
  const callbackFailed = searchParams.get("error") === "callback";

  // /auth/callback sent us back with an unusable code.
  useEffect(() => {
    if (!callbackFailed) return;
    notify.error("ลิงก์ยืนยันหมดอายุหรือไม่ถูกต้อง กรุณาเข้าสู่ระบบอีกครั้ง", {
      id: "auth-callback-failed",
    });
  }, [callbackFailed]);

  // Already signed in? Go straight to the app instead of the form.
  useEffect(() => {
    if (!supabase) return;
    let cancelled = false;
    void supabase.auth.getSession().then(({ data }) => {
      if (!cancelled && data.session) {
        router.replace(nextPath ?? "/");
      }
    });
    return () => {
      cancelled = true;
    };
  }, [supabase, router, nextPath]);

  const [errors, setErrors] = useState<{ username?: string; password?: string }>({});

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    setSubmitError("");

    if (!supabase) {
      setSubmitError("เว็บนี้ยังไม่ได้ตั้งค่าการเชื่อมต่อฐานข้อมูล จึงยังเข้าสู่ระบบไม่ได้ กรุณาใช้เว็บ production ที่ตั้งค่าแล้ว");
      notify.error(
        "ยังไม่ได้ตั้งค่าการเชื่อมต่อ Supabase — กรุณากรอก NEXT_PUBLIC_SUPABASE_URL และ NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ใน .env.local ก่อนใช้ระบบสมาชิก"
      );
      return;
    }
    const nextErrors: { username?: string; password?: string } = {};
    if (!username.trim()) nextErrors.username = "กรุณากรอกชื่อผู้ใช้";
    if (!password) nextErrors.password = "กรุณากรอกรหัสผ่าน";
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      requestAnimationFrame(() => document.getElementById(nextErrors.username ? "login-username" : "login-password")?.focus());
      return;
    }

    startSubmit(async () => {
      try {
        const result = await signInWithUsername({
          username,
          password,
          next: searchParams.get("next"),
        });
        if (!result.ok) {
          setSubmitError(result.error);
          notify.error(result.error);
          return;
        }
        notify.success("เข้าสู่ระบบสำเร็จ กำลังเปิดรายการของคุณ");
        router.replace(result.redirectTo);
        router.refresh();
      } catch (actionError) {
        setSubmitError(authErrorMessage(actionError));
        notify.error(authErrorMessage(actionError));
      }
    });
  }

  return (
    <AuthCard
      title="เข้าสู่ระบบ"
      description="กรอกชื่อผู้ใช้และรหัสผ่านเพื่อเข้าใช้งาน"
      footer={
        <>
          ยังไม่มีบัญชี?{" "}
          <Link href="/register" className="font-medium text-text-link hover:underline">
            สมัครสมาชิก
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {!supabase && <p role="alert" className="rounded-container-sm bg-feedback-warning-background p-3 text-sm text-feedback-warning-foreground">ยังไม่ได้ตั้งค่าฐานข้อมูลสำหรับเว็บนี้ จึงยังเข้าสู่ระบบไม่ได้</p>}
        {submitError && <p role="alert" className="rounded-container-sm bg-feedback-danger-background p-3 text-sm text-feedback-danger-foreground">{submitError}</p>}
        <div className="space-y-1.5">
          <Label htmlFor="login-username">ชื่อผู้ใช้</Label>
          <Input
            id="login-username"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="เช่น max.b"
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            aria-invalid={!!errors.username}
            aria-describedby={errors.username ? "login-username-error" : undefined}
          />
          <FieldError id="login-username-error" message={errors.username} />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <Label htmlFor="login-password">รหัสผ่าน</Label>
            <Link
              href="/forgot-password"
              className="text-xs font-medium text-text-link hover:underline"
            >
              ลืมรหัสผ่าน?
            </Link>
          </div>
          <Input
            id="login-password"
            type="password"
            autoComplete="current-password"
            placeholder="••••••••"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            aria-invalid={!!errors.password}
            aria-describedby={errors.password ? "login-password-error" : undefined}
          />
          <FieldError id="login-password-error" message={errors.password} />
        </div>

        <Button type="submit" className="w-full" disabled={submitting || !supabase}>
          {submitting ? "กำลังเข้าสู่ระบบ…" : "เข้าสู่ระบบ"}
        </Button>
      </form>
    </AuthCard>
  );
}
