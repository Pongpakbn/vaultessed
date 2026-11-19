import type { Metadata } from "next";

import { RegisterForm } from "@/components/auth/RegisterForm";

export const metadata: Metadata = {
  title: "สมัครสมาชิก",
};

export default function RegisterPage() {
  return (
    <main className="flex min-h-svh items-center justify-center bg-background-canvas px-4 py-10">
      <RegisterForm />
    </main>
  );
}
