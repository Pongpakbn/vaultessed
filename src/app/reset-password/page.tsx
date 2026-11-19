import type { Metadata } from "next";

import { ResetPasswordForm } from "@/components/auth/ResetPasswordForm";

export const metadata: Metadata = {
  title: "ตั้งรหัสผ่านใหม่",
};

export default function ResetPasswordPage() {
  return (
    <main className="flex min-h-svh items-center justify-center bg-background-canvas px-4 py-10">
      <ResetPasswordForm />
    </main>
  );
}
