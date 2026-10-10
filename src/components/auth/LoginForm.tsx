"use client";

// Username + password sign-in through a server action (the email
// lookup happens on the server). Never fakes a session: without
// Supabase credentials the form explains that login is unavailable
// instead of pretending to work.

import { useEffect, useState, useTransition, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { TriangleAlert } from "lucide-react";

import { AuthCard } from "@/components/auth/AuthCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authErrorMessage, sanitizeNextPath } from "@/lib/auth";
import { signInWithUsername } from "@/lib/auth-actions";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = sanitizeNextPath(searchParams.get("next"));
  const supabase = getSupabaseBrowserClient();

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(
    // /auth/callback sent us back with an unusable code.
    searchParams.get("error") === "callback"
      ? "ลิงก์ยืนยันหมดอายุหรือไม่ถูกต้อง กรุณาเข้าสู่ระบบอีกครั้ง"
      : null
  );
  const [submitting, startSubmit] = useTransition();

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

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    setError(null);

    if (!supabase) {
      setError(
        "ยังไม่ได้ตั้งค่าการเชื่อมต่อ Supabase — กรุณากรอก NEXT_PUBLIC_SUPABASE_URL และ NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ใน .env.local ก่อนใช้ระบบสมาชิก"
      );
      return;
    }
    if (!username.trim() || !password) {
      setError("กรุณากรอกชื่อผู้ใช้และรหัสผ่าน");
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
          setError(result.error);
          return;
        }
        router.replace(result.redirectTo);
        router.refresh();
      } catch (actionError) {
        setError(authErrorMessage(actionError));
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
          <Link href="/register" className="font-medium text-primary hover:underline">
            สมัครสมาชิก
          </Link>
        </>
      }
    >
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
          <Label htmlFor="login-username">ชื่อผู้ใช้</Label>
          <Input
            id="login-username"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="เช่น max.b"
            value={username}
            onChange={(event) => setUsername(event.target.value)}
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <Label htmlFor="login-password">รหัสผ่าน</Label>
            <Link
              href="/forgot-password"
              className="text-xs font-medium text-primary hover:underline"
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
          />
        </div>

        <Button type="submit" className="w-full" disabled={submitting}>
          {submitting ? "กำลังเข้าสู่ระบบ…" : "เข้าสู่ระบบ"}
        </Button>
      </form>
    </AuthCard>
  );
}
