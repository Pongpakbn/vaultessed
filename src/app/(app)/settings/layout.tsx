import { PageHeader } from "@/components/layout/page-header";
import { SettingsFrame } from "@/components/settings/settings-frame";

export default function SettingsLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <PageHeader title="Settings" description="Profile, security, actual balance and payday cycle" />
      <SettingsFrame>{children}</SettingsFrame>
    </>
  );
}
