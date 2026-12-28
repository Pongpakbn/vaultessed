// The sign-in background: two faint cats along the bottom edge, one either side of the card. On the left the cat
// reaches for a door handle (the door stands next to the card); on the right it lies on its back with a ball of yarn.
// Decorative only: aria-hidden, no pointer input, behind the card. Placement and opacity live in styles.css
// (.wds-auth-backdrop); each picture is cropped from its 4:3 artboard to the ink so it can sit near the edges.
import type { CSSProperties } from 'react';
import { CatYarnIllustration, UnauthorizedIllustration } from '@/ds/illustrations';

/** Artboard of every illustration in the set. */
const ART = { w: 1440, h: 1080 };

/** Where the ink sits in the artboard, in artboard units. */
interface Crop { x: number; y: number; w: number; h: number }

const DOOR: Crop = { x: 410, y: 180, w: 640, h: 730 };
const YARN: Crop = { x: 230, y: 270, w: 980, h: 540 };

/** Sizes the crop window (aspect ratio) and places the whole artboard inside it so only the crop shows. */
function cropStyles(crop: Crop): { frame: CSSProperties; art: CSSProperties } {
  return {
    frame: { aspectRatio: `${crop.w} / ${crop.h}` },
    art: {
      position: 'absolute',
      width: `${(ART.w / crop.w) * 100}%`,
      maxWidth: 'none',
      left: `${(-crop.x / crop.w) * 100}%`,
      top: `${(-crop.y / crop.h) * 100}%`,
    },
  };
}

const door = cropStyles(DOOR);
const yarn = cropStyles(YARN);

export function AuthBackdrop() {
  return (
    <div aria-hidden="true" data-slot="auth-backdrop" className="wds-auth-backdrop">
      <div className="wds-auth-backdrop__art wds-auth-backdrop__art--left" style={door.frame}>
        <UnauthorizedIllustration style={door.art} />
      </div>
      <div className="wds-auth-backdrop__art wds-auth-backdrop__art--right" style={yarn.frame}>
        <CatYarnIllustration style={yarn.art} />
      </div>
    </div>
  );
}
