"use client";

import { useAuth } from "@/components/providers/auth-provider";
import { SettingsSection } from "@/components/settings/settings-section";
import { Badge } from "@/components/ui/badge";

const FUTURE_FEATURES = ["อ่านสลิปด้วย OCR บนหน้าเว็บ"];

export function AboutSettingsContent() {
  const { user } = useAuth();

  return (
    <>
      <SettingsSection
        title="ที่เก็บข้อมูล"
        description={
          user
            ? "ข้อมูลทั้งหมด (รายจ่าย รายรับ บิล งบประมาณ และโปรไฟล์) บันทึกลง Supabase ตามบัญชีของคุณ"
            : "ขั้นตอนนี้เป็น Frontend + Mock Data — ข้อมูลทั้งหมดเป็นข้อมูลสมมติ และไม่มีการบันทึกถาวร (รีเฟรชหน้าแล้วข้อมูลจะกลับเป็นค่าเริ่มต้น)"
        }
      >
        <p className="text-xs text-muted-foreground">
          finance-dashboard v0.1.0 — Next.js + TypeScript + Tailwind CSS + shadcn/ui
        </p>
      </SettingsSection>

      <SettingsSection title="ฟีเจอร์ที่จะเพิ่มในอนาคต">
        <ul className="space-y-2">
          {FUTURE_FEATURES.map((feature) => (
            <li key={feature} className="flex items-center justify-between gap-2 text-sm">
              <span className="text-muted-foreground">{feature}</span>
              <Badge variant="outline">ยังไม่เปิดใช้งาน</Badge>
            </li>
          ))}
        </ul>
      </SettingsSection>
    </>
  );
}
