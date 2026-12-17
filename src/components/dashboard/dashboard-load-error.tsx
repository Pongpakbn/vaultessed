"use client";
import { Disclosure, ErrorState } from "@pongpakbn/ui";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { formatCurrency } from "@/lib/format";
import type { SavedEntry } from "@/lib/entry-drafts";

export function DashboardLoadError({ saved, error, onRetry }: { saved?: SavedEntry | null; error: string | null; onRetry: () => void }) {
  // Same card and ErrorState as the list pages (ListErrorCard), so a failed load looks the same on every screen.
  if (!saved) return <Card>
    <CardContent>
      <ErrorState live title="โหลดข้อมูลแดชบอร์ดไม่สำเร็จ" description={error ?? "กรุณาลองอีกครั้ง"} onRetry={onRetry} retryLabel="ลองใหม่" />
    </CardContent>
  </Card>;
  return <div role="alert" className="space-y-3 rounded-container-md border border-feedback-danger-border/30 p-4">
    <p className="font-medium">บันทึก{saved.kind === "expense" ? "รายจ่าย" : "รายรับ"} {formatCurrency(saved.amount)} สำเร็จแล้ว</p>
    <p className="text-sm text-text-secondary">แต่โหลดข้อมูลล่าสุดไม่สำเร็จ ยอดและรายการอาจยังไม่อัปเดต ไม่ต้องบันทึกรายการเดิมซ้ำ ให้ลองโหลดข้อมูลอีกครั้ง</p>
    <Disclosure summary="รายละเอียดการโหลด"><p className="mt-2 break-words text-xs text-text-secondary">{error}</p></Disclosure>
    <Button variant="outline" onClick={onRetry}>โหลดข้อมูลล่าสุด</Button>
  </div>;
}
