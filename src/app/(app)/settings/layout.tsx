import { PageHeader } from "@/components/layout/page-header";
import { SettingsFrame } from "@/components/settings/settings-frame";

export default function SettingsLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <PageHeader title="ตั้งค่า" description="โปรไฟล์ ความปลอดภัย ยอดเงินจริง และรอบเงินเดือน" />
      <SettingsFrame>{children}</SettingsFrame>
    </>
  );
}
