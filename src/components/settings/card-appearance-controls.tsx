"use client";

import { useState } from "react";
import { CheckIcon } from "@pongpakbn/icons";
import { SegmentedControl } from "@/components/shared/segmented-control";
import { CARD_ARTWORKS, CARD_PATTERNS, CARD_TONES, type WalletCardDesign } from "@/lib/wallet-card-design";
import { CARD_STYLES, type CardStyle } from "@/lib/wallet-card-style";
import { cn } from "@/lib/utils";
import { WalletCardArtwork } from "@/components/wallet/wallet-card-artwork";
import { WalletCardPattern } from "@/components/wallet/wallet-card-pattern";
import styles from "./card-appearance-controls.module.css";

type Category = "tone" | "pattern" | "artwork";
const SLOTS = ["wallet-card-slot-1", "wallet-card-slot-2", "wallet-card-slot-3", "wallet-card-slot-4", "wallet-card-slot-5", "wallet-card-slot-6"];

export function CardAppearanceControls({ cardStyle, onCardStyle, design, onDesign }: {
  cardStyle: CardStyle;
  onCardStyle: (value: CardStyle) => void;
  design: WalletCardDesign;
  onDesign: (value: Partial<WalletCardDesign>) => void;
}) {
  const [category, setCategory] = useState<Category>("tone");
  const tone = CARD_TONES.find(option => option.id === design.tone)!;
  const choiceClass = (selected: boolean) => cn(styles.choice, "wds-focus-ring", selected ? "border-border-strong bg-background-subtle text-text-primary" : "border-border-subtle bg-surface-card text-text-secondary hover:border-border-strong");
  const check = (selected: boolean) => selected ? <CheckIcon aria-hidden="true" className={cn("size-3.5", styles.check)} /> : null;
  return <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-label-sm text-text-secondary">พื้นบัตร</span>
        <SegmentedControl<CardStyle> label="พื้นบัตร" value={cardStyle} onChange={onCardStyle} scrollable options={CARD_STYLES.map(option => [option.id, option.label] as const)} />
      </div>
      <SegmentedControl<Category> label="หมวดปรับแต่งบัตร" value={category} onChange={setCategory} scrollable options={[["tone", "สีบัตร"], ["pattern", "ลวดลาย"], ["artwork", "รูปประกอบ"]]} />
      {category === "tone" ? <>
        {cardStyle !== "color" ? <p className="text-caption text-text-secondary">เลือกพื้นสีเพื่อใช้สีที่เลือกกับบัตร</p> : null}
        <div role="group" aria-label="สีบัตร" className="grid grid-cols-4 gap-2 sm:grid-cols-7">
          {CARD_TONES.map(option => <button key={option.id} type="button" aria-pressed={design.tone === option.id} aria-label={`สีบัตร ${option.label}`} onClick={() => { onDesign({ tone: option.id }); onCardStyle("color"); }} className={choiceClass(design.tone === option.id)}>
            <span aria-hidden="true" className={styles.swatch}>{option.slot === null ? SLOTS.map(slot => <span key={slot} className={cn(slot, styles.color)} />) : <span className={cn(SLOTS[option.slot - 1], styles.color)} />}</span>
            <span className="text-caption">{option.label}</span>{check(design.tone === option.id)}
          </button>)}
        </div>
      </> : null}
      {category === "pattern" ? <div role="group" aria-label="ลวดลายบัตร" className="grid grid-cols-3 gap-2 sm:grid-cols-5">
        {CARD_PATTERNS.map(option => <button key={option.id} type="button" aria-pressed={design.pattern === option.id} aria-label={`ลวดลาย ${option.label}`} onClick={() => onDesign({ pattern: option.id })} className={choiceClass(design.pattern === option.id)}>
          <span aria-hidden="true" className={cn(styles.patternPreview, SLOTS[(tone.slot ?? 1) - 1])}><WalletCardPattern pattern={option.id} /></span>
          <span className="text-caption">{option.label}</span>{check(design.pattern === option.id)}
        </button>)}
      </div> : null}
      {category === "artwork" ? <div className="space-y-3">
        {[...new Set(CARD_ARTWORKS.map(option => option.category))].map(group => <div key={group}>
          <p className="mb-2 text-caption text-text-secondary">{group}</p>
          <div role="group" aria-label={`รูปประกอบ ${group}`} className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {CARD_ARTWORKS.filter(option => option.category === group).map(option => <button key={option.id} type="button" aria-pressed={design.artwork === option.id} aria-label={`รูปประกอบ ${option.label}`} onClick={() => onDesign({ artwork: option.id })} className={choiceClass(design.artwork === option.id)}>
              <span aria-hidden="true" className={styles.artworkPreview}><WalletCardArtwork artwork={option.id} /></span>
              <span className="text-caption">{option.label}</span>{check(design.artwork === option.id)}
            </button>)}
          </div>
        </div>)}
      </div> : null}
      <p className="text-caption text-text-secondary">ใช้ดีไซน์เดียวกันกับทุกบัตร รวมถึงบัตรที่เพิ่มใหม่</p>
  </div>;
}
