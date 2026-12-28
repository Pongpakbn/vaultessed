'use client';
// The cat choices as cards, like the Workspace cat gallery: a big circle with the cat centred in it, the name, and
// the breed line. One radio group (a single Tab stop, arrow keys move and select). Used by the account page and the
// profile dialog so a person picks a picture the same way everywhere.
import { useRef, type KeyboardEvent, type ReactNode } from 'react';
export interface AccountAvatar {
  id: string;
  /** Visible name of the avatar (the cat's name); it is the radio's accessible name. */
  name: string;
  src: string;
  /** A short line under the name, such as the breed. */
  description?: string;
}

export interface AvatarGridProps {
  legend: string;
  avatars: readonly AccountAvatar[];
  /** An avatar id; empty or unknown means none is chosen yet. */
  value: string;
  onValueChange(value: string): void;
  disabled?: boolean;
}

const tile = 'flex min-w-0 cursor-pointer flex-col items-center gap-stack-xs rounded-container-sm border bg-surface-card p-inset-sm text-center transition-colors duration-fast hover:bg-interactive-hover disabled:cursor-not-allowed disabled:opacity-60 wds-focus-ring';

function Circle({ children }: { children: ReactNode }) {
  return <span aria-hidden="true" className="flex size-[5.5rem] shrink-0 items-center justify-center overflow-hidden rounded-pill bg-surface-sunken text-heading-lg text-text-secondary">{children}</span>;
}

export function AvatarGrid({ legend, avatars, value, onValueChange, disabled = false }: AvatarGridProps) {
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  const ids = avatars.map((item) => item.id);
  const selected = ids.includes(value) ? value : undefined;
  // With nothing chosen the first card is the single Tab stop.
  const stop = selected ?? ids[0];

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (disabled || ids.length === 0) return;
    const forward = event.key === 'ArrowRight' || event.key === 'ArrowDown';
    const backward = event.key === 'ArrowLeft' || event.key === 'ArrowUp';
    if (!forward && !backward) return;
    event.preventDefault();
    const index = ids.indexOf(stop);
    const next = (index + (forward ? 1 : -1) + ids.length) % ids.length;
    onValueChange(ids[next]);
    refs.current[next]?.focus();
  };

  const cls = (id: string) => `${tile} ${selected === id ? 'border-control-checked bg-interactive-selected' : 'border-border-subtle'}`;

  return (
    <div role="radiogroup" aria-label={legend} onKeyDown={onKeyDown} className="grid grid-cols-2 gap-stack-sm sm:grid-cols-4">
      {avatars.map((item, index) => (
        <button
          key={item.id}
          ref={(node) => { refs.current[index] = node; }}
          type="button"
          role="radio"
          aria-checked={selected === item.id}
          tabIndex={stop === item.id ? 0 : -1}
          disabled={disabled}
          onClick={() => onValueChange(item.id)}
          className={cls(item.id)}
        >
          <Circle><img src={item.src} alt="" width={88} height={88} className="size-full object-contain" /></Circle>
          <span className="text-label-md text-text-primary">{item.name}</span>
          {item.description && <span className="text-caption text-text-secondary">{item.description}</span>}
        </button>
      ))}
    </div>
  );
}
