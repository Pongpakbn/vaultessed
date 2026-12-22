"use client";

import { useState, type CSSProperties } from "react";
import { Alert, FileDropzone } from "@pongpakbn/ui";
import { CheckIcon, TrashIcon } from "@pongpakbn/icons";
import { Button } from "@/components/ui/button";
import { SegmentedControl } from "@/components/shared/segmented-control";
import { CARD_PATTERNS, cardColor, designColor, toneSlot, type WalletCardDesign } from "@/lib/wallet-card-design";
import { CARD_IMAGE_ACCEPT, CardImageError, prepareCardImage } from "@/lib/wallet-card-images";
import { cn } from "@/lib/utils";
import { ColorWheel } from "@/components/wallet/color-wheel";
import { WalletCardPattern } from "@/components/wallet/wallet-card-pattern";
import styles from "./card-appearance-controls.module.css";

type Category = "image" | "tone" | "pattern";
const SLOTS = ["wallet-card-slot-1", "wallet-card-slot-2", "wallet-card-slot-3", "wallet-card-slot-4", "wallet-card-slot-5", "wallet-card-slot-6"];

export function CardAppearanceControls({ design, onDesign, image, onImage }: {
  design: WalletCardDesign;
  onDesign: (value: Partial<WalletCardDesign>) => void;
  /** The card's own picture, or null. Color and pattern still dress the back, and the front when there is no picture. */
  image: string | null;
  onImage: (image: string | null) => Promise<void>;
}) {
  const [category, setCategory] = useState<Category>("image");
  const [preparing, setPreparing] = useState(false);
  const [error, setError] = useState("");
  const pick = async (file: File | null) => {
    setError("");
    if (!file) return;
    setPreparing(true);
    try { await onImage(await prepareCardImage(file)); }
    catch (cause) { setError(cause instanceof CardImageError ? cause.message : "The image could not be saved. Try again."); }
    finally { setPreparing(false); }
  };
  const coveredNote = image ? <p className="text-caption text-text-secondary">Your image covers the color and pattern on the front of the card.</p> : null;
  const toneSlotIndex = toneSlot(design.tone);
  const slot = toneSlotIndex ? SLOTS[toneSlotIndex - 1] : undefined;
  // A custom colour reaches the pattern previews the same way it reaches the card: as --wallet-accent.
  const drawn = cardColor(design);
  const accent = drawn ? { "--wallet-accent": drawn } as CSSProperties : undefined;
  const choiceClass = (selected: boolean) => cn(styles.choice, "wds-focus-ring", selected ? "border-control-checked bg-interactive-selected font-medium text-text-primary" : "border-border-subtle bg-surface-card text-text-secondary hover:border-border-strong dark:border-disabled-border");
  const check = (selected: boolean) => selected ? <span className={cn("flex size-4 items-center justify-center rounded-full bg-control-checked text-control-checked-foreground", styles.check)}><CheckIcon size="inherit" strokeWidth={2.5} className="text-xs" aria-hidden="true" /></span> : null;
  return <div className="space-y-4">
    <SegmentedControl<Category> label="Card style sections" value={category} onChange={setCategory} scrollable options={[["image", "Image"], ["tone", "Card color"], ["pattern", "Pattern"]]} />
    {category === "image" ? <div className="space-y-3">
      {/* The picked file is not kept: it is cropped, saved, and shown on the card preview above. */}
      <FileDropzone id="card-image" accept={CARD_IMAGE_ACCEPT} file={null} invalid={!!error} disabled={preparing} hint="JPG, PNG or WebP up to 15 MB" onFileChange={file => void pick(file)} />
      {error ? <Alert role="alert" tone="danger" title={error} /> : null}
      <p className="text-caption text-text-secondary">Cropped to fit the card and saved in this browser only. Avoid photos that show your full card number.</p>
      {image ? <Button type="button" variant="outline" disabled={preparing} onClick={() => { setError(""); void onImage(null); }}><TrashIcon className="size-4" aria-hidden="true" />Remove image</Button> : null}
    </div> : null}
    {category === "tone" || category === "pattern" ? coveredNote : null}
    {/* One wheel for every card: it opens on the card's current color, preset or not, and any pick makes it custom. */}
    {category === "tone" ? <div className="space-y-3">
      <ColorWheel value={designColor(design)} onChange={color => onDesign({ tone: "custom", color })} />
      <p className="text-caption text-text-secondary">Light colors are shown a little darker on the card, so its text stays readable.</p>
    </div> : null}
    {category === "pattern" ? <div role="group" aria-label="Card pattern" className="grid grid-cols-3 gap-2 sm:grid-cols-5">
      {CARD_PATTERNS.map(option => <button key={option.id} type="button" aria-pressed={design.pattern === option.id} aria-label={`Pattern ${option.label}`} onClick={() => onDesign({ pattern: option.id })} className={choiceClass(design.pattern === option.id)}>
        <span aria-hidden="true" className={cn(styles.patternPreview, slot)} style={accent}><WalletCardPattern pattern={option.id} /></span>
        <span className="text-caption">{option.label}</span>{check(design.pattern === option.id)}
      </button>)}
    </div> : null}
  </div>;
}
