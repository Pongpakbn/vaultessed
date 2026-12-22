"use client";

import { useState } from "react";
import { CheckIcon } from "@pongpakbn/icons";
import { SegmentedControl } from "@/components/shared/segmented-control";
import { CARD_CHARACTERS, CARD_PATTERNS, CARD_TONES, characterImage, toneSlot, type WalletCardDesign } from "@/lib/wallet-card-design";
import { cn } from "@/lib/utils";
import { WalletCardPattern } from "@/components/wallet/wallet-card-pattern";
import styles from "./card-appearance-controls.module.css";

type Category = "character" | "tone" | "pattern";
const SLOTS = ["wallet-card-slot-1", "wallet-card-slot-2", "wallet-card-slot-3", "wallet-card-slot-4", "wallet-card-slot-5", "wallet-card-slot-6"];

export function CardAppearanceControls({ design, onDesign }: {
  design: WalletCardDesign;
  onDesign: (value: Partial<WalletCardDesign>) => void;
}) {
  const [category, setCategory] = useState<Category>("character");
  const slot = SLOTS[toneSlot(design.tone) - 1];
  const choiceClass = (selected: boolean) => cn(styles.choice, "wds-focus-ring", selected ? "border-control-checked bg-interactive-selected font-medium text-text-primary" : "border-border-subtle bg-surface-card text-text-secondary hover:border-border-strong dark:border-disabled-border");
  const check = (selected: boolean) => selected ? <span className={cn("flex size-4 items-center justify-center rounded-full bg-control-checked text-control-checked-foreground", styles.check)}><CheckIcon size="inherit" strokeWidth={2.5} className="text-xs" aria-hidden="true" /></span> : null;
  return <div className="space-y-4">
    <SegmentedControl<Category> label="Card style sections" value={category} onChange={setCategory} scrollable options={[["character", "Character"], ["tone", "Card color"], ["pattern", "Pattern"]]} />
    {category === "character" ? <div role="group" aria-label="Character" className="grid grid-cols-3 gap-2 sm:grid-cols-5">
      {CARD_CHARACTERS.map(option => <button key={option.id} type="button" aria-pressed={design.character === option.id} aria-label={`Character ${option.label}`} onClick={() => onDesign({ character: option.id })} className={choiceClass(design.character === option.id)}>
        <span aria-hidden="true" className={cn(styles.characterPreview, slot)} style={option.id === "none" ? undefined : { backgroundImage: `url(${characterImage(option.id)})` }} />
        <span className="text-caption">{option.label}</span>{check(design.character === option.id)}
      </button>)}
    </div> : null}
    {category === "tone" ? <div role="group" aria-label="Card color" className="grid grid-cols-3 gap-2 sm:grid-cols-6">
      {CARD_TONES.map(option => <button key={option.id} type="button" aria-pressed={design.tone === option.id} aria-label={`Card color ${option.label}`} onClick={() => onDesign({ tone: option.id })} className={choiceClass(design.tone === option.id)}>
        <span aria-hidden="true" className={styles.swatch}><span className={cn(SLOTS[option.slot - 1], styles.color)} /></span>
        <span className="text-caption">{option.label}</span>{check(design.tone === option.id)}
      </button>)}
    </div> : null}
    {category === "pattern" ? <div role="group" aria-label="Card pattern" className="grid grid-cols-3 gap-2 sm:grid-cols-5">
      {CARD_PATTERNS.map(option => <button key={option.id} type="button" aria-pressed={design.pattern === option.id} aria-label={`Pattern ${option.label}`} onClick={() => onDesign({ pattern: option.id })} className={choiceClass(design.pattern === option.id)}>
        <span aria-hidden="true" className={cn(styles.patternPreview, slot)}><WalletCardPattern pattern={option.id} /></span>
        <span className="text-caption">{option.label}</span>{check(design.pattern === option.id)}
      </button>)}
    </div> : null}
  </div>;
}
