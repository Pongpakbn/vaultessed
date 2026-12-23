"use client";

import type { ReactNode } from "react";

import { CardAppearanceControls } from "@/components/settings/card-appearance-controls";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { WalletCardDesign } from "@/lib/wallet-card-design";

/**
 * Image, colour and pattern of the card in front on /wallet, with a live preview. Choices save as they are made
 * (on this browser), so the one button closes the dialog and there is nothing to cancel.
 */
export function CardAppearanceDialog({ open, onOpenChange, cardName, preview, design, onDesign, image, onImage }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  cardName: string;
  /** The card as it looks now, usually in a TiltCard. */
  preview: ReactNode;
  design: WalletCardDesign;
  onDesign: (patch: Partial<WalletCardDesign>) => void;
  image: string | null;
  onImage: (image: string | null) => Promise<void>;
}) {
  return <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="sm:max-w-lg">
      <DialogHeader>
        <DialogTitle>Customize {cardName}</DialogTitle>
        <DialogDescription>Changes only this card. Saved automatically in this browser</DialogDescription>
      </DialogHeader>
      <div className="mx-auto w-full max-w-sm" aria-label="Card preview">{preview}</div>
      <CardAppearanceControls design={design} onDesign={onDesign} image={image} onImage={onImage} />
      <DialogFooter><Button type="button" onClick={() => onOpenChange(false)}>Done</Button></DialogFooter>
    </DialogContent>
  </Dialog>;
}
