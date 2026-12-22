"use client";

import { useEffect, useRef } from "react";

import { animateCat, type CatSceneName } from "@/lib/cat-motion";
import type { SafeToSpendResult } from "@/types/finance";
import { cn } from "@/lib/utils";
import styles from "./cat-scene.module.css";

export type { CatSceneName };

/** The still props around the cat; the cat itself is the layer that moves. */
const LAYERS: Record<CatSceneName, { back?: string; cat: string; front?: string }> = {
  setup: { cat: "setup-cat" },
  "on-track": { back: "on-track-back", cat: "on-track-cat", front: "on-track-front" },
  careful: { back: "careful-back", cat: "careful-cat" },
  overspent: { cat: "overspent-cat" },
};

/** The scene always follows the status the card already shows, so the picture and the words never disagree. */
export function catSceneFor(status: SafeToSpendResult["status"] | null): CatSceneName {
  if (status === null) return "setup";
  return status === "at_risk" ? "overspent" : status === "caution" ? "careful" : "on-track";
}

function Layer({ name, className }: { name: string; className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element -- a small static WebP from public/; next/image adds nothing
  return <img src={`/safe-to-spend/${name}.webp`} alt="" className={cn(styles.layer, className)} />;
}

function Moth() {
  return (
    <svg viewBox="-14 -10 28 20" className={styles.moth}>
      <path className={styles.wing} d="M0 0C-4-9-13-9-12-2S-4 6 0 2Z" />
      <path className={styles.wing} d="M0 0C4-9 13-9 12-2S4 6 0 2Z" />
      <rect x="-1.4" y="-4" width="2.8" height="10" rx="1.4" />
    </svg>
  );
}

/** Decorative: the status is in the card's text, so screen readers skip the picture. */
export function CatScene({ scene, className }: { scene: CatSceneName; className?: string }) {
  const { back, cat, front } = LAYERS[scene];
  const catRef = useRef<HTMLImageElement>(null);
  useEffect(() => (catRef.current ? animateCat(catRef.current, scene) : undefined), [scene]);

  return (
    <div aria-hidden="true" data-cat-scene={scene} className={cn(styles.stage, className)}>
      <div className={styles.ground} />
      <div key={scene} className={styles.scene}>
        {back ? <Layer name={back} /> : null}
        {/* eslint-disable-next-line @next/next/no-img-element -- also the texture the moving copy is drawn from */}
        <img ref={catRef} src={`/safe-to-spend/${cat}.webp`} alt="" className={styles.layer} />
        {front ? <Layer name={front} /> : null}
        {scene === "setup" ? [0, 1, 2].map(i => <span key={i} className={styles.sleep}>z</span>) : null}
        {scene === "on-track" ? [0, 1, 2, 3].map(i => <span key={i} className={styles.bubble} />) : null}
        {scene === "careful" ? <span className={styles.drop} /> : null}
        {scene === "overspent" ? <Moth /> : null}
      </div>
    </div>
  );
}
