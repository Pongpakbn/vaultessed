"use client";
import { Button } from "@/components/ui/button";
import { formatCurrency } from "@/lib/format";
import type { SavedEntry } from "@/lib/entry-drafts";

export function DashboardLoadError({ saved, error, onRetry }: { saved?: SavedEntry | null; error: string | null; onRetry: () => void }) {
  return <div role="alert" className="space-y-3 rounded-xl border border-destructive/30 p-4">
    {saved ? <>
      <p className="font-medium">บันทึก{saved.kind === "expense" ? "รายจ่าย" : "รายรับ"} {formatCurrency(saved.amount)} สำเร็จแล้ว</p>
      <p className="text-sm text-muted-foreground">แต่โหลดข้อมูลล่าสุดไม่สำเร็จ ยอดและรายการอาจยังไม่อัปเดต ไม่ต้องบันทึกรายการเดิมซ้ำ ให้ลองโหลดข้อมูลอีกครั้ง</p>
      <details><summary className="cursor-pointer text-xs text-muted-foreground">รายละเอียดการโหลด</summary><p className="mt-2 break-words text-xs text-muted-foreground">{error}</p></details>
    </> : <p className="text-sm text-destructive">โหลดข้อมูลแดชบอร์ดไม่สำเร็จ: {error}</p>}
    <Button variant="outline" onClick={onRetry}>{saved ? "โหลดข้อมูลล่าสุด" : "ลองใหม่"}</Button>
  </div>;
}
