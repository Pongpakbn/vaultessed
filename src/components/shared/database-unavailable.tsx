import Link from "next/link";

/** A terminal state, rather than a loader, when this installation has no database. */
export function DatabaseUnavailable() {
  return <div role="status" className="space-y-2 rounded-container-sm bg-feedback-warning-background p-4 text-sm text-feedback-warning-foreground">
    <p className="font-medium">เว็บนี้ยังไม่พร้อมเชื่อมต่อข้อมูลจริง</p>
    <p>ขณะนี้ใช้งานได้เฉพาะข้อมูลตัวอย่าง การสมัครสมาชิก การกู้รหัสผ่าน และการตั้งค่าที่ต้องบันทึกข้อมูลยังใช้งานไม่ได้</p>
    <Link href="/" className="inline-flex min-h-11 items-center underline">กลับหน้าภาพรวม</Link>
  </div>;
}
