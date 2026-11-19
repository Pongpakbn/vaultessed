"use client";

// Signs the user out via Supabase Auth. The proxy then keeps every app
// page behind /login; we also navigate there explicitly for instant
// feedback.

import { LogOutIcon } from "@pongpakbn/icons";
import { useState } from "react";
import { useRouter } from "next/navigation";

import { useAuth } from "@/components/providers/auth-provider";
import { Button } from "@/components/ui/button";

export function LogoutButton({
  variant = "outline",
}: {
  variant?: "outline" | "destructive" | "ghost";
}) {
  const { signOut } = useAuth();
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function handleLogout() {
    if (busy) return;
    setBusy(true);
    try {
      await signOut();
      router.replace("/login");
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <Button variant={variant} onClick={handleLogout} disabled={busy}>
      <LogOutIcon className="size-4" />
      {busy ? "กำลังออกจากระบบ…" : "ออกจากระบบ"}
    </Button>
  );
}
