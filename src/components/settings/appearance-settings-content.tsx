"use client";

import Link from "next/link";
import { SettingsSection } from "@/components/settings/settings-section";
import { buttonVariants } from "@/components/ui/button";
import { WalletCard } from "@/components/wallet/wallet-card";
import { CardAppearanceControls } from "@/components/settings/card-appearance-controls";
import { useWalletCardDesign } from "@/lib/wallet-card-design";
import { useCardStyle } from "@/lib/wallet-card-style";

export function AppearanceSettingsContent() {
  const [cardStyle, setCardStyle] = useCardStyle();
  const [design, setDesign] = useWalletCardDesign();
  return <>
    <SettingsSection title="ตัวอย่างบัตร" description="ดูตัวอย่างดีไซน์ขณะเลือกสี ลวดลาย และรูปประกอบ">
      <div className="mx-auto w-full max-w-md" aria-label="ตัวอย่างรูปแบบบัตร">
        <WalletCard
          account={{ id: "appearance-preview", name: "ตัวอย่างบัตร", institution: "vaultessed", numberLast4: "1234" }}
          summary={{ variant: "debit", balance: null, owed: null, statement: null }}
          cardStyle={cardStyle} design={design} accentSlot={1}
        />
      </div>
    </SettingsSection>
    <SettingsSection title="ปรับแต่งบัตร" description="ใช้กับบัตรทุกใบ รวมถึงบัตรที่เพิ่มใหม่ บันทึกการเปลี่ยนแปลงอัตโนมัติบนเบราว์เซอร์นี้">
      <CardAppearanceControls cardStyle={cardStyle} onCardStyle={setCardStyle} design={design} onDesign={setDesign} />
      <Link href="/wallet" className={buttonVariants({ variant: "outline" })}>ดูในกระเป๋าบัตร</Link>
    </SettingsSection>
  </>;
}
