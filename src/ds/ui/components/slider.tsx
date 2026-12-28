'use client';
// Slider — pick a number (or a range of two) on a continuous or stepped scale: volume, brightness, a duration.
// Radix Slider: role="slider" per thumb, arrow keys / Home / End / PageUp/Down, one Tab stop per thumb.
// Use it when the exact value matters less than the direction ("louder"); when it must be exact, use Input/AmountInput.
// A visible label (or aria-label) is required: the slider has no text of its own. Token colors are the same as Switch
// (control.track / control.checked / control.thumb), so contrast is already gated in every brand and mode.
import { useId, useState, type ReactNode } from 'react';
import { Slider as S } from 'radix-ui';
import { cn } from '../lib/cn';

export interface SliderProps {
  /** Visible label that names the slider. Pass `aria-label` instead when the label lives elsewhere. */
  label?: ReactNode;
  'aria-label'?: string;
  /** One number = a single thumb; two = a range. Controlled. */
  value?: number[];
  defaultValue?: number[];
  onValueChange?: (value: number[]) => void;
  /** Fires once when the user releases the thumb: use it to save, not onValueChange (which fires while dragging). */
  onValueCommit?: (value: number[]) => void;
  min?: number;
  max?: number;
  step?: number;
  disabled?: boolean;
  /** Show the current value (joined by "–" for a range) at the end of the label row. */
  showValue?: boolean;
  /** Format the shown value, e.g. (v) => `${v}%`. */
  formatValue?: (value: number) => string;
  name?: string;
  id?: string;
  className?: string;
}

export function Slider({
  label, 'aria-label': ariaLabel, value, defaultValue, onValueChange, onValueCommit, min = 0, max = 100, step = 1,
  disabled, showValue, formatValue = String, name, id, className,
}: SliderProps) {
  const auto = useId();
  const sliderId = id ?? `slider-${auto}`;
  const labelId = label ? `${sliderId}-label` : undefined;
  // Radix needs an array; track internal value when uncontrolled so showValue follows drags.
  const [inner, setInner] = useState<number[]>(() => defaultValue ?? [min]);
  const shown = value ?? inner;
  return (
    <div className={cn('flex flex-col gap-stack-sm', className)}>
      {(label || showValue) && (
        <div className="flex items-baseline justify-between gap-inline-md">
          {label ? <span id={labelId} className="text-label-md text-text-primary">{label}</span> : <span />}
          {showValue && <span className="tabular-nums text-caption text-text-secondary">{shown.map(formatValue).join('–')}</span>}
        </div>
      )}
      <S.Root
        data-slot="slider"
        id={sliderId}
        name={name}
        value={value}
        defaultValue={value === undefined ? (defaultValue ?? [min]) : undefined}
        onValueChange={(next) => {
          if (value === undefined) setInner(next);
          onValueChange?.(next);
        }}
        onValueCommit={onValueCommit}
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        // Taller hit area on touch screens; the visible track stays thin.
        className="relative flex h-icon-lg w-full touch-none select-none items-center pointer-coarse:min-h-touch-target data-[disabled]:cursor-not-allowed"
      >
        <S.Track className="relative h-inline-xs grow overflow-hidden rounded-pill bg-control-track data-[disabled]:bg-disabled-background">
          <S.Range className="absolute h-full rounded-pill bg-control-checked data-[disabled]:bg-disabled-foreground" />
        </S.Track>
        {shown.map((_, i) => (
          <S.Thumb
            key={i}
            aria-label={ariaLabel}
            aria-labelledby={!ariaLabel ? labelId : undefined}
            className={cn(
              'wds-focus-ring block size-icon-md rounded-pill border border-control-checked bg-control-thumb shadow-raised transition-colors duration-fast',
              'data-[disabled]:cursor-not-allowed data-[disabled]:border-disabled-foreground',
            )}
          />
        ))}
      </S.Root>
    </div>
  );
}
