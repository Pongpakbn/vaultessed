"use client";

// Signs the user out via Supabase Auth. The proxy then keeps every app
// page behind /login; we also navigate there explicitly for instant
// feedback.

import { LogOutIcon } from "@pongpakbn/icons";
import { IconButton } from "@pongpakbn/ui";
import { useState } from "react";
import { useRouter } from "next/navigation";

import { useAuth } from "@/components/providers/auth-provider";
import { Button } from "@/components/ui/button";

export function LogoutButton({
  variant = "outline",
  iconOnly = false,
  className,
}: {
  variant?: "outline" | "destructive" | "ghost";
  /** Just the icon, named by its tooltip and aria-label (the sidebar footer). */
  iconOnly?: boolean;
  className?: string;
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

  if (iconOnly) {
    return <IconButton label={busy ? "กำลังออกจากระบบ…" : "ออกจากระบบ"} icon={<LogOutIcon />} variant="ghost" onClick={handleLogout} disabled={busy} className={className} />;
  }
  return (
    <Button variant={variant} onClick={handleLogout} disabled={busy} className={className}>
      <LogOutIcon className="size-4" />
      {busy ? "กำลังออกจากระบบ…" : "ออกจากระบบ"}
    </Button>
  );
}

/** The full-width logout on the phone "เพิ่มเติม" page (no sidebar there). Nothing when signed out (sample mode). */
export function MobileLogoutButton() {
  const { user } = useAuth();
  if (!user) return null;
  return <LogoutButton className="mt-3 w-full lg:hidden" />;
}
