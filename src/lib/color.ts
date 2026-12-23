// HSV <-> #rrggbb for the card color wheel. Hue in degrees [0, 360), saturation and value in [0, 1].

export type Hsv = { h: number; s: number; v: number };

export function hexToHsv(hex: string): Hsv {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  let h = 0;
  if (d) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h = (h * 60 + 360) % 360;
  }
  return { h, s: max ? d / max : 0, v: max };
}

export function hsvToRgb({ h, s, v }: Hsv): [number, number, number] {
  const c = v * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = v - c;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return [r + m, g + m, b + m].map(value => Math.round(value * 255)) as [number, number, number];
}

export const hsvToHex = (hsv: Hsv) => `#${hsvToRgb(hsv).map(value => value.toString(16).padStart(2, "0")).join("")}`;

/** Where a point lies on a wheel of this radius centred at (0, 0): hue clockwise from the right, saturation by distance. */
export function wheelPoint(x: number, y: number, radius: number): { h: number; s: number } {
  return { h: ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360, s: Math.min(1, Math.hypot(x, y) / radius) };
}
