// Label — contract: docs/architecture/05 §Input. A standalone <label> for controls that sit outside a
// Field (a row with a Switch, a composite control, a legacy form). Prefer Field, which also wires the
// hint and error text; use Label only when you wire `htmlFor` and the control's own `aria-describedby`
// yourself. Server-component safe (no hooks, no directive).
import type { ComponentProps } from 'react';
import { cn } from '../lib/cn';

export function Label({ className, ...props }: ComponentProps<'label'>) {
  return (
    <label
      data-slot="label"
      className={cn(
        'flex items-baseline gap-inline-xs text-label-md text-text-primary select-none peer-disabled:cursor-not-allowed peer-disabled:text-disabled-foreground',
        className,
      )}
      {...props}
    />
  );
}
