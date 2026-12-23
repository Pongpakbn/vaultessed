"use client";

import { useCallback, useSyncExternalStore } from "react";

// A card's own background image. Kept in IndexedDB on this device, like the rest of a card's look (wallet-card-design):
// images are too big for localStorage, and nothing about them goes to the server.

/** Card face ratio (ISO/IEC 7810 ID-1) and the size an image is stored at: sharp on a 2x screen, about 100 KB. */
export const CARD_RATIO = 1.586;
const OUT_WIDTH = 960;
const OUT_HEIGHT = Math.round(OUT_WIDTH / CARD_RATIO);
export const CARD_IMAGE_ACCEPT = "image/jpeg,image/png,image/webp";
export const CARD_IMAGE_MAX_BYTES = 15 * 1024 * 1024;

export type CardImages = Readonly<Record<string, string>>;
export class CardImageError extends Error {}

/** The centred part of a width x height picture that fills a card without stretching. */
export function coverCrop(width: number, height: number, ratio = CARD_RATIO) {
  if (width / height > ratio) {
    const sw = height * ratio;
    return { sx: (width - sw) / 2, sy: 0, sw, sh: height };
  }
  const sh = width / ratio;
  return { sx: 0, sy: (height - sh) / 2, sw: width, sh };
}

/** Reads a picked file and returns it cropped to the card's shape, as a data URL. Throws CardImageError with copy for the user. */
export async function prepareCardImage(file: File): Promise<string> {
  if (!CARD_IMAGE_ACCEPT.split(",").includes(file.type)) throw new CardImageError("Choose a JPG, PNG or WebP image.");
  if (file.size > CARD_IMAGE_MAX_BYTES) throw new CardImageError("This image is over 15 MB. Choose a smaller one.");
  let bitmap: ImageBitmap;
  try { bitmap = await createImageBitmap(file); } catch { throw new CardImageError("This image could not be opened. Try another JPG, PNG or WebP file."); }
  try {
    const canvas = document.createElement("canvas");
    canvas.width = OUT_WIDTH;
    canvas.height = OUT_HEIGHT;
    const context = canvas.getContext("2d");
    if (!context) throw new CardImageError("This browser could not prepare the image. Try again.");
    const { sx, sy, sw, sh } = coverCrop(bitmap.width, bitmap.height);
    context.imageSmoothingQuality = "high";
    context.drawImage(bitmap, sx, sy, sw, sh, 0, 0, OUT_WIDTH, OUT_HEIGHT);
    const webp = canvas.toDataURL("image/webp", 0.85);
    // Browsers without a WebP encoder hand back a PNG instead, which is several times bigger.
    return webp.startsWith("data:image/webp") ? webp : canvas.toDataURL("image/jpeg", 0.85);
  } finally {
    bitmap.close();
  }
}

const DB_NAME = "vaultessed";
const STORE = "wallet-card-images";
const CHANNEL = "vaultessed:wallet-card-images";
const EMPTY: CardImages = Object.freeze({});

let images: CardImages = EMPTY;
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach(listener => listener());

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function withStore<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb();
  try {
    return await new Promise<T>((resolve, reject) => {
      const request = run(db.transaction(STORE, mode).objectStore(STORE));
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  } finally {
    db.close();
  }
}

async function loadAll(): Promise<void> {
  const [keys, values] = await Promise.all([withStore("readonly", store => store.getAllKeys()), withStore("readonly", store => store.getAll())]);
  const next: Record<string, string> = {};
  keys.forEach((key, index) => { if (typeof key === "string" && typeof values[index] === "string") next[key] = values[index]; });
  images = next;
  emit();
}

const load = () => (loading ??= loadAll().catch(() => { /* no IndexedDB (private window): images last for this visit */ }));

let channel: BroadcastChannel | null = null;
function subscribe(listener: () => void) {
  listeners.add(listener);
  void load();
  if (!channel && typeof BroadcastChannel !== "undefined") {
    channel = new BroadcastChannel(CHANNEL);
    channel.onmessage = () => { loading = null; void load(); };
  }
  return () => { listeners.delete(listener); };
}

async function write(cardId: string, image: string | null) {
  images = image === null ? Object.fromEntries(Object.entries(images).filter(([id]) => id !== cardId)) : { ...images, [cardId]: image };
  emit();
  try {
    if (image === null) await withStore("readwrite", store => store.delete(cardId));
    else await withStore("readwrite", store => store.put(image, cardId));
    channel?.postMessage(cardId);
  } catch { /* kept in memory for this visit */ }
}

/** Every card's own image by account id, and a setter (null removes it). Saved on this device only. */
export function useWalletCardImages(): [CardImages, (cardId: string, image: string | null) => Promise<void>] {
  const current = useSyncExternalStore(subscribe, () => images, () => EMPTY);
  const set = useCallback((cardId: string, image: string | null) => write(cardId, image), []);
  return [current, set];
}

/** A saved image for this id, read as an own key so ids such as "constructor" find nothing. */
export const cardImage = (all: CardImages, cardId: string): string | null => Object.hasOwn(all, cardId) ? all[cardId] : null;
