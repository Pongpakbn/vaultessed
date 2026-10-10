"use client";

// Sets a new password for the session the reset link created
// (/auth/callback exchanged the emailed code). Without that session the
// link was expired or opened in another browser, so the form points
// back to /forgot-password instead.

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { TriangleAlert } from "lucide-react";

import { AuthCard } from "@/components/auth/AuthCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  authErrorMessage,
  MIN_PASSWORD_LENGTH,
  PASSWORD_MISMATCH_MESSAGE,
  PASSWORD_TOO_SHORT_MESSAGE,
} from "@/lib/auth";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type SessionState = "checking" | "ready" | "missing";

export function ResetPasswordForm() {
  const router = useRouter();
  const supabase = getSupabaseBrowserClient();
  const [session, setSession] = useState<SessionState>("checking");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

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
    setError(null);

    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(PASSWORD_TOO_SHORT_MESSAGE);
      return;
    }
    if (password !== confirm) {
      setError(PASSWORD_MISMATCH_MESSAGE);
      return;
    }

    setSubmitting(true);
    const { error: updateError } = await supabase.auth.updateUser({ password });
    setSubmitting(false);
    if (updateError) {
      setError(authErrorMessage(updateError));
      return;
    }
    router.replace("/");
    router.refresh();
  }

  if (!supabase || session === "missing") {
    return (
      <AuthCard
        title="ลิงก์ใช้ไม่ได้แล้ว"
        description="ลิงก์ตั้งรหัสผ่านหมดอายุ หรือเปิดคนละเบราว์เซอร์กับที่ขอไว้"
        footer={
          <Link href="/forgot-password" className="font-medium text-primary hover:underline">
            ขอลิงก์ใหม่
          </Link>
        }
      >
        <p className="text-sm text-muted-foreground">
          ขอลิงก์ใหม่แล้วเปิดจากอีเมลในเบราว์เซอร์เดียวกัน
        </p>
      </AuthCard>
    );
  }

  return (
    <AuthCard title="ตั้งรหัสผ่านใหม่" description="รหัสผ่านใหม่ต้องยาวอย่างน้อย 8 ตัวอักษร">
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
          <Label htmlFor="reset-password">รหัสผ่านใหม่</Label>
          <Input
            id="reset-password"
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="reset-password-confirm">ยืนยันรหัสผ่านใหม่</Label>
          <Input
            id="reset-password-confirm"
            type="password"
            autoComplete="new-password"
            value={confirm}
            onChange={(event) => setConfirm(event.target.value)}
          />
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
