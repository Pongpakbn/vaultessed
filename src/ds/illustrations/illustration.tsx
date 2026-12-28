// Illustration base. Server-component safe (no hooks, no directive).
// The ink is currentColor. The wds-illustration class (styles in @/ds/ui styles.css) sets it to the
// primary text colour in both modes, so in dark mode the ink is crisp off-white
// (docs/architecture/12-illustrations.md 12.2). Width follows the container; height keeps the ratio.
import type { Ref, SVGProps } from 'react';

export interface IllustrationProps extends Omit<SVGProps<SVGSVGElement>, 'children' | 'ref' | 'viewBox'> {
  /** Accessible name. Omit when the heading and text beside it say the same (the usual case): aria-hidden. */
  label?: string;
  ref?: Ref<SVGSVGElement>;
}

const pascal = (s: string) => s.replace(/(^|-)(\w)/g, (_, __, c: string) => c.toUpperCase());

export function createIllustration(name: string, viewBox: string, d: string) {
  function Illustration({ label, className, style, ...props }: IllustrationProps) {
    const named = Boolean(label || props['aria-label'] || props['aria-labelledby']);
    return (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox={viewBox}
        fill="currentColor"
        focusable="false"
        data-slot="illustration"
        data-illustration={name}
        className={className ? `wds-illustration ${className}` : 'wds-illustration'}
        style={{ display: 'block', width: '100%', height: 'auto', ...style }}
        role={named ? 'img' : undefined}
        aria-label={label}
        aria-hidden={named ? undefined : true}
        {...props}
      >
        <path d={d} fillRule="evenodd" />
      </svg>
    );
  }
  Illustration.displayName = `${pascal(name)}Illustration`;
  return Illustration;
}
