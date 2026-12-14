"use client";

import type { ReactNode } from "react";

import { CardAppearanceControls } from "@/components/settings/card-appearance-controls";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { WalletCardDesign } from "@/lib/wallet-card-design";

/**
 * Character, colour and pattern of the card in front on /wallet, with a live preview. Choices save as they are made
 * (on this browser), so the one button closes the dialog and there is nothing to cancel.
 */
export function CardAppearanceDialog({ open, onOpenChange, cardName, preview, design, onDesign }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  cardName: string;
  /** The card as it looks now, usually in a TiltCard. */
  preview: ReactNode;
  design: WalletCardDesign;
  onDesign: (patch: Partial<WalletCardDesign>) => void;
}) {
  return <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="max-h-dialog overflow-y-auto sm:max-w-lg">
      <DialogHeader>
        <DialogTitle>ปรับแต่งบัตร {cardName}</DialogTitle>
        <DialogDescription>เปลี่ยนเฉพาะใบนี้ บันทึกอัตโนมัติบนเบราว์เซอร์นี้</DialogDescription>
      </DialogHeader>
      <div className="mx-auto w-full max-w-sm" aria-label="ตัวอย่างรูปแบบบัตร">{preview}</div>
      <CardAppearanceControls design={design} onDesign={onDesign} />
      <DialogFooter><Button type="button" onClick={() => onOpenChange(false)}>เสร็จสิ้น</Button></DialogFooter>
    </DialogContent>
  </Dialog>;
}
