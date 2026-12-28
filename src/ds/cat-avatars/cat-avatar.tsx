import type { CSSProperties, ImgHTMLAttributes, Ref } from 'react';
import {
  catAvatarBackgrounds, catAvatarSizes, getCatAvatar, getCatAvatarSrc,
  type CatAvatarBackground, type CatAvatarId, type CatAvatarSize,
} from './catalog';

export interface CatAvatarProps extends Omit<ImgHTMLAttributes<HTMLImageElement>, 'src' | 'srcSet' | 'sizes' | 'width' | 'height' | 'children'> {
  /** Stable cat ID. Defaults to Marmalade ('ginger'). */
  cat?: CatAvatarId;
  /** Preset or a positive pixel size. Defaults to md (40). */
  size?: CatAvatarSize;
  /** A preset circle color, or any CSS background color. */
  background?: CatAvatarBackground | CSSProperties['backgroundColor'];
  /** Public URL of the directory populated by cat-avatars-copy. Supports an app base path or CDN. */
  assetBaseUrl?: string;
  /** Use an empty string beside a visible user name; otherwise identify the user, not the cat breed. */
  alt?: string;
  ref?: Ref<HTMLImageElement>;
}

/** Plain React 19 image: no hooks, browser APIs, stylesheet or Workspace dependency. */
export function CatAvatar({
  cat = 'ginger', size = 'md', background = 'cream', assetBaseUrl = '/cat-avatars', alt,
  style, decoding = 'async', draggable = false, ref, ...props
}: CatAvatarProps) {
  const diameter = typeof size === 'number' ? size : catAvatarSizes[size];
  if (!Number.isFinite(diameter) || diameter <= 0) throw new RangeError('CatAvatar size must be a positive finite pixel value or a known preset.');
  const info = getCatAvatar(cat);
  const backgroundColor = background && Object.hasOwn(catAvatarBackgrounds, background)
    ? catAvatarBackgrounds[background as CatAvatarBackground] : background;
  const resolvedAlt = alt ?? (props['aria-label'] || props['aria-labelledby'] ? undefined : '');
  return <img
    {...props}
    ref={ref}
    src={getCatAvatarSrc(info.id, assetBaseUrl)}
    alt={resolvedAlt}
    width={diameter}
    height={diameter}
    decoding={decoding}
    draggable={draggable}
    data-slot="cat-avatar"
    data-cat-avatar={info.id}
    style={{
      display: 'inline-block', verticalAlign: 'middle', flexShrink: 0,
      width: diameter, height: diameter, borderRadius: '50%', objectFit: 'contain',
      backgroundColor, ...style,
    }}
  />;
}
