"use client";

// Danger zone on /settings: permanently deletes the account and every
// record in it. The confirm button stays disabled until the user types
// their own email; the server checks the same thing again.

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Trash2, TriangleAlert } from "lucide-react";

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { deleteConfirmationMatches } from "@/lib/auth";

export function DeleteAccountCard({ email }: { email: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const confirmed = deleteConfirmationMatches(typed, email);

  function changeOpen(next: boolean) {
    if (busy) return;
    setOpen(next);
    setTyped("");
    setError(null);
  }

  async function deleteAccount() {
    if (busy || !confirmed) return;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/account/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: typed }),
      });
      const data = (await response.json().catch(() => null)) as
        | { ok?: boolean; message?: string }
        | null;
      if (!response.ok || !data?.ok) {
        setError(data?.message ?? "ลบบัญชีไม่สำเร็จ โปรดลองอีกครั้ง");
        setBusy(false);
        return;
      }
      // The route already signed out and cleared the auth cookies.
      router.replace("/login");
      router.refresh();
    } catch {
      setError("เชื่อมต่อเซิร์ฟเวอร์ไม่สำเร็จ กรุณาตรวจสอบอินเทอร์เน็ตแล้วลองใหม่");
      setBusy(false);
    }
  }

  return (
    <Card className="border-destructive/40">
      <CardHeader>
        <CardTitle className="text-destructive">ลบบัญชี</CardTitle>
        <CardDescription>
          ลบบัญชีและข้อมูลทั้งหมดถาวร ทั้งรายจ่าย รายรับ บิล งบประมาณ
          การตั้งค่า และการเชื่อม LINE/Discord · กู้คืนไม่ได้
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Button variant="destructive" onClick={() => changeOpen(true)}>
          <Trash2 className="size-4" />
          ลบบัญชีนี้
        </Button>
      </CardContent>

      <AlertDialog open={open} onOpenChange={changeOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>ลบบัญชีถาวร?</AlertDialogTitle>
            <AlertDialogDescription>
              ข้อมูลทั้งหมดของ {email} จะถูกลบและกู้คืนไม่ได้
              พิมพ์อีเมลของบัญชีนี้เพื่อยืนยัน
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="delete-account-email">อีเมลของบัญชี</Label>
            <Input
              id="delete-account-email"
              type="email"
              autoComplete="off"
              value={typed}
              onChange={(event) => setTyped(event.target.value)}
              placeholder={email}
            />
          </div>
          {error ? (
            <p role="alert" className="flex items-center gap-1 text-sm text-destructive">
              <TriangleAlert className="size-4" />
              {error}
            </p>
          ) : null}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>ยกเลิก</AlertDialogCancel>
            <Button
              variant="destructive"
              onClick={deleteAccount}
              disabled={!confirmed || busy}
            >
              {busy ? "กำลังลบ…" : "ลบบัญชีถาวร"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}
