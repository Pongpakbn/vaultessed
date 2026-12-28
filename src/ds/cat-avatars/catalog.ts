/** Stable identifiers to save in account data; display names may change. */
export const catAvatarIds = ['ginger', 'siamese', 'calico', 'tuxedo', 'british', 'persian', 'ragdoll', 'tabby'] as const;
export type CatAvatarId = (typeof catAvatarIds)[number];

export interface CatAvatarInfo {
  readonly id: CatAvatarId;
  readonly name: string;
  readonly description: string;
  readonly descriptionTh: string;
  readonly file: string;
}

export const catAvatars = [
  { id: 'ginger', name: 'Marmalade', description: 'Ginger tabby', descriptionTh: 'ส้มลายเสือ', file: 'cat-ginger.webp' },
  { id: 'siamese', name: 'Mocha', description: 'Siamese', descriptionTh: 'วิเชียรมาศ', file: 'cat-siamese.webp' },
  { id: 'calico', name: 'Peaches', description: 'Calico', descriptionTh: 'สามสี', file: 'cat-calico.webp' },
  { id: 'tuxedo', name: 'Domino', description: 'Tuxedo', descriptionTh: 'ทักซิโด้', file: 'cat-tuxedo.webp' },
  { id: 'british', name: 'Pebble', description: 'British shorthair', descriptionTh: 'บริติช ชอร์ตแฮร์', file: 'cat-british.webp' },
  { id: 'persian', name: 'Cloud', description: 'Cream Persian', descriptionTh: 'เปอร์เซียครีม', file: 'cat-persian.webp' },
  { id: 'ragdoll', name: 'Bluebell', description: 'Bicolor Ragdoll', descriptionTh: 'แร็กดอลล์', file: 'cat-ragdoll.webp' },
  { id: 'tabby', name: 'Maple', description: 'Brown tabby', descriptionTh: 'น้ำตาลลายเสือ', file: 'cat-tabby.webp' },
] as const satisfies readonly CatAvatarInfo[];

export function isCatAvatarId(value: unknown): value is CatAvatarId {
  return typeof value === 'string' && (catAvatarIds as readonly string[]).includes(value);
}

/** Invalid/stale persisted IDs resolve to Marmalade rather than a broken image. */
export function getCatAvatar(id: unknown = 'ginger'): CatAvatarInfo {
  return catAvatars.find((cat) => cat.id === id) ?? catAvatars[0];
}

/** Copy the packaged assets to a public directory once per consuming app. */
export function getCatAvatarSrc(id: CatAvatarId, assetBaseUrl = '/cat-avatars'): string {
  return `${assetBaseUrl.replace(/\/+$/, '')}/${getCatAvatar(id).file}`;
}

export const catAvatarSizes = { xs: 24, sm: 32, md: 40, lg: 64, xl: 96, '2xl': 128 } as const;
export type CatAvatarSize = keyof typeof catAvatarSizes | number;

export const catAvatarBackgrounds = {
  cream: '#F9EBDD', sage: '#E6ECE5', sky: '#E6ECF1', rose: '#F5E7DF', white: '#FFFFFF', transparent: 'transparent',
} as const;
export type CatAvatarBackground = keyof typeof catAvatarBackgrounds;
