"use client";

import Link from "next/link";
import { useAuth } from "@/components/providers/auth-provider";
import { SettingsSection } from "@/components/settings/settings-section";

export function AboutSettingsContent() {
  const { user } = useAuth();
  return <>
    <SettingsSection title="ข้อมูลของคุณเก็บที่ไหน" description={user ? "รายการและการตั้งค่าบันทึกใน Supabase แยกตามบัญชีผู้ใช้ของคุณ" : "ขณะนี้เป็นโหมดข้อมูลตัวอย่าง การแก้ไขยังไม่บันทึกถาวร และอาจเริ่มใหม่เมื่อเปลี่ยนหน้าหรือรีเฟรช"}>
      <p className="text-sm text-text-secondary">นำเข้า Statement โดยเปิด PDF ในเบราว์เซอร์ ระบบเก็บเฉพาะข้อมูลรายการที่เลือก ไม่เก็บ PDF หรือรหัสเปิดไฟล์</p>
    </SettingsSection>
    <SettingsSection title="ส่งออกข้อมูล" description="เลือกตัวกรองที่ต้องการในหน้ารายการ แล้วกดส่งออก CSV ระบบส่งออกทุกรายการที่ตรงตัวกรอง รวมรายการข้ามหน้า">
      <div className="flex flex-wrap gap-4 text-sm"><Link href="/expenses" className="inline-flex min-h-11 items-center text-text-brand underline">ส่งออกรายจ่าย</Link><Link href="/incomes" className="inline-flex min-h-11 items-center text-text-brand underline">ส่งออกรายรับ</Link></div>
    </SettingsSection>
    <SettingsSection title="เมื่อพบข้อมูลไม่ตรง" description="ตรวจเดือนที่เลือก รายการจาก Statement เงินโอน เงินคืน และรายการที่อาจซ้ำก่อนตั้งยอดเงินจริงใหม่">
      <p className="text-sm text-text-secondary">หากแจ้งปัญหากับผู้ดูแล ให้ระบุหน้าที่พบ เวลา และขั้นตอนที่ทำ โดยปิดบังรหัสผ่านและข้อมูลส่วนตัวในภาพประกอบ</p>
      <Link href="/statements" className="inline-flex min-h-11 items-center text-sm text-text-brand underline">นำเข้าและตรวจ Statement</Link>
    </SettingsSection>
    <SettingsSection title="เวอร์ชัน"><p className="text-sm text-text-secondary">vaultessed 0.1.0</p></SettingsSection>
  </>;
}
