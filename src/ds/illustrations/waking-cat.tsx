import type { IllustrationProps } from './illustration';
import { wakingCatArt } from './waking-cat.paths';

export interface WakingCatIllustrationProps extends IllustrationProps {
  /** Auto respects reduced motion; play is for a user-requested preview. */
  motion?: 'auto' | 'play' | 'pause';
}

const scope = '[data-slot="waking-cat"]';
const rules = (root: string) => `
${root} .wds-waking-head { animation: wds-waking-head 4s ease-in-out infinite; transform-origin: 860px 645px; }
${root} .wds-waking-eye-open { animation: wds-waking-eye-open 4s steps(1, end) infinite; }
${root} .wds-waking-eye-closed { animation: wds-waking-eye-closed 4s steps(1, end) infinite; }
${root} .wds-waking-tail { animation: wds-waking-tail 4s ease-in-out infinite; transform-origin: 600px 800px; }
`;
const styles = `
${scope} .wds-waking-eye-closed { visibility: hidden; }
${rules(`${scope}:is([data-motion="play"], [data-motion="pause"])`)}
@media (prefers-reduced-motion: no-preference) { ${rules(`${scope}[data-motion="auto"]`)} }
[data-motion="reduce"] ${scope}[data-motion="auto"] .wds-waking-head,
[data-motion="reduce"] ${scope}[data-motion="auto"] .wds-waking-eye-open,
[data-motion="reduce"] ${scope}[data-motion="auto"] .wds-waking-eye-closed,
[data-motion="reduce"] ${scope}[data-motion="auto"] .wds-waking-tail { animation: none; }
${scope}[data-motion="pause"] [class] { animation-play-state: paused; }
@keyframes wds-waking-head { 0%, 100% { transform: rotate(-1deg); } 50% { transform: rotate(1.5deg) translateY(-4px); } }
@keyframes wds-waking-eye-open { 0%, 43%, 47%, 100% { visibility: visible; } 44%, 46% { visibility: hidden; } }
@keyframes wds-waking-eye-closed { 0%, 43%, 47%, 100% { visibility: hidden; } 44%, 46% { visibility: visible; } }
@keyframes wds-waking-tail { 0%, 100% { transform: rotate(-2deg); } 50% { transform: rotate(3deg); } }
`;

/** Cat waking up: head and tail transforms, with a crisp two-pose eyelid blink. */
export function WakingCatIllustration({ motion = 'auto', label, className, style, ...props }: WakingCatIllustrationProps) {
  const named = Boolean(label || props['aria-label'] || props['aria-labelledby']);
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox={wakingCatArt.viewBox} fill="currentColor" fillRule="evenodd" focusable="false"
      data-slot="waking-cat" data-illustration="cat-waking" data-motion={motion}
      className={['wds-illustration', className].filter(Boolean).join(' ')}
      style={{ display: 'block', width: '100%', height: 'auto', ...style }}
      role={named ? 'img' : undefined}
      aria-label={label}
      aria-hidden={named ? undefined : true}
      {...props}>
      <style>{styles}</style>
      <g className="wds-waking-tail"><path d={wakingCatArt.paths.tail} /></g>
      <path d={wakingCatArt.paths.body} />
      <g className="wds-waking-head">
        <path d={wakingCatArt.paths.head} />
        <g className="wds-waking-eye-open"><path d={wakingCatArt.paths.eye} /></g>
        <g className="wds-waking-eye-closed"><path d={wakingCatArt.paths.closedEye} transform="translate(-180 -10)" /></g>
      </g>
    </svg>
  );
}
