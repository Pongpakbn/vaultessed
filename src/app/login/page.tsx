import type { Metadata } from "next";
import { Suspense } from "react";

import { LoginForm } from "@/components/auth/LoginForm";

export const metadata: Metadata = {
  title: "เข้าสู่ระบบ",
};

export default function LoginPage() {
  return (
    <main className="flex min-h-svh items-center justify-center bg-background-canvas px-4 py-10">
      {/* Suspense: LoginForm reads ?next= via useSearchParams */}
      <Suspense fallback={null}>
        <LoginForm />
      </Suspense>
    </main>
  );
}
