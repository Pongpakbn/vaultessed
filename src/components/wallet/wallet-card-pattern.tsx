import type { CardPattern } from "@/lib/wallet-card-design";

const RAYS = Array.from({ length: 16 }, (_, i) => (i * Math.PI) / 8);
const point = (angle: number, radius: number) => `${(330 + Math.cos(angle) * radius).toFixed(1)} ${(100 + Math.sin(angle) * radius).toFixed(1)}`;

const hexagon = (x: number, y: number) => `M${x} ${y - 22}l19 11v22l-19 11-19-11v-22Z`;
const HEXES = [[300, 40], [338, 40], [376, 40], [319, 73], [357, 73], [395, 73], [414, 106], [433, 139], [281, 7], [243, 271], [262, 238], [281, 271], [414, 238], [395, 271]];
const STARS = [[228, 46], [272, 82], [318, 38], [366, 66], [420, 30], [398, 122], [430, 188], [356, 214], [300, 250], [240, 226], [206, 140]];

/** Reused at full card size and in the picker. Drawn on the right side, leaving the left to the labels. */
export function WalletCardPattern({ pattern, className }: { pattern: CardPattern; className?: string }) {
  if (pattern === "none") return null;
  return <svg aria-hidden="true" viewBox="0 0 448 283" preserveAspectRatio="xMaxYMid slice" className={className} fill="currentColor" data-pattern={pattern}>
    {pattern === "arcs" ? <>
      <g fill="none" stroke="currentColor" strokeWidth="2">
        <ellipse cx="340" cy="130" rx="125" ry="88" transform="rotate(-28 340 130)" />
        <ellipse cx="352" cy="150" rx="150" ry="70" transform="rotate(-40 352 150)" />
      </g>
      <path d="M448 6 372 118l-6-4ZM448 74l-68 72-3-5ZM176 283l96-52 3 6ZM214 283l90-32 2 5Z" />
    </> : null}
    {pattern === "halo" ? <>
      <g fill="none" stroke="currentColor">
        <circle cx="336" cy="104" r="92" strokeWidth="3" />
        <circle cx="336" cy="104" r="112" strokeWidth="1" opacity="0.5" />
      </g>
      <path d="M448 40 392 150l56-38ZM448 150l-70 90 70-40ZM210 283l74-64-30 64Z" opacity="0.6" />
    </> : null}
    {pattern === "rays" ? <>
      {RAYS.map((angle, i) => <path key={i} d={`M${point(angle - 0.025, 82)}L${point(angle, i % 2 ? 150 : 220)}L${point(angle + 0.025, 82)}Z`} />)}
      <g fill="none" stroke="currentColor" strokeWidth="2">
        <circle cx="330" cy="100" r="66" strokeDasharray="70 14" />
        <circle cx="330" cy="100" r="76" opacity="0.5" />
      </g>
    </> : null}
    {pattern === "hex" ? <g fill="none" stroke="currentColor" strokeWidth="2">{HEXES.map(([x, y]) => <path key={`${x}-${y}`} d={hexagon(x, y)} />)}</g> : null}
    {pattern === "stripes" ? <>
      <path d="M300 0h46L190 283h-46Z" opacity="0.55" />
      <path d="M362 0h22L228 283h-22Z" />
      <path d="M402 0h46v34L310 283h-64Z" opacity="0.35" />
    </> : null}
    {pattern === "contour" ? <g fill="none" stroke="currentColor" strokeWidth="1.6">
      {[0, 1, 2, 3, 4, 5].map(i => <path key={i} d={`M${200 + i * 34} 0C${170 + i * 36} 90 ${330 + i * 22} 120 ${270 + i * 28} 190S${250 + i * 34} 260 ${262 + i * 36} 283`} />)}
    </g> : null}
    {pattern === "stars" ? <>
      <path d="M228 46 272 82 318 38 366 66 420 30M366 66l32 56 32 66-74 26-56 36-60-24" fill="none" stroke="currentColor" strokeWidth="1" opacity="0.6" />
      {STARS.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={i % 3 ? 3 : 6} />)}
    </> : null}
    {pattern === "facets" ? <>
      <path d="M448 0v96L372 0Z" opacity="0.7" />
      <path d="M352 0h26L214 190l-8-10Z" opacity="0.45" />
      <path d="M448 108v64l-92 111h-62Z" opacity="0.55" />
      <path d="M448 196v87h-66Z" />
    </> : null}
  </svg>;
}
