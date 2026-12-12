import type { CardPattern } from "@/lib/wallet-card-design";

/** Reused at full card size and in the design picker. All marks stay below the content. */
export function WalletCardPattern({ pattern, className }: { pattern: CardPattern; className?: string }) {
  if (pattern === "none") return null;
  return <svg aria-hidden="true" viewBox="0 0 448 283" preserveAspectRatio="none" className={className} fill="currentColor">
    {pattern === "patches" ? <>
      <path d="M303 0h145v84c-37 38-120 55-133 8C308 65 297 28 303 0Z" />
      <path d="M76 90c40-17 85 7 87 43 3 44-68 62-94 28-20-25-19-57 7-71Z" opacity="0.8" />
    </> : null}
    {pattern === "waves" ? <g fill="none" stroke="currentColor" strokeWidth="10" strokeLinecap="round">
      <path d="M-20 210C80 70 170 340 290 190S418 88 480 110" />
      <path d="M-20 180C80 40 170 310 290 160S418 58 480 80" />
      <path d="M-20 150C80 10 170 280 290 130S418 28 480 50" />
    </g> : null}
    {pattern === "dots" ? <g>{Array.from({ length: 40 }, (_, i) => <circle key={i} cx={18 + (i % 8) * 60} cy={20 + Math.floor(i / 8) * 60} r="4" />)}</g> : null}
    {pattern === "grid" ? <g fill="none" stroke="currentColor" strokeWidth="1.5">
      {Array.from({ length: 10 }, (_, i) => <path key={`v${i}`} d={`M${i * 50} 0v283`} />)}
      {Array.from({ length: 6 }, (_, i) => <path key={`h${i}`} d={`M0 ${i * 50}h448`} />)}
    </g> : null}
  </svg>;
}
