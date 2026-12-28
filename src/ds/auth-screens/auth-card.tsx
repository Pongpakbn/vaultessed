'use client';
import { useEffect, useRef, type ReactNode } from 'react';
import { Card, Stack } from '@/ds/ui';

export type AuthStatusTone = 'neutral' | 'danger' | 'success' | 'warning';

const iconTone: Record<AuthStatusTone, string> = {
  neutral: 'text-text-secondary',
  danger: 'text-feedback-danger-icon',
  success: 'text-feedback-success-icon',
  warning: 'text-feedback-warning-icon',
};

export interface AuthCardProps {
  title: string;
  description?: ReactNode;
  icon?: ReactNode;
  iconTone?: AuthStatusTone;
  children?: ReactNode;
  footer?: ReactNode;
  /** Move focus to the h1 when the card replaces another screen (state change). */
  focusTitle?: boolean;
  /** Extra content between description and children (project context, alerts). */
  before?: ReactNode;
  titleId?: string;
  /**
   * A mascot image that clings to the card's top-right corner (head above the top edge, front paws over it). Use art
   * drawn for it: a transparent image whose chest line sits at 84.5% of its width from the top (see styles.css,
   * .wds-auth-perch). Decorative: rendered with an empty alt.
   */
  perchSrc?: string;
}

export function AuthCard({ title, description, icon, iconTone: tone = 'neutral', children, footer, focusTitle = false, before, titleId, perchSrc }: AuthCardProps) {
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (focusTitle) heading.current?.focus();
  }, [focusTitle]);

  const card = (
    <Card variant="outlined" padding="none">
      <div className="p-inset-md sm:p-inset-lg">
        <Stack gap="lg">
          {icon && (
            <span aria-hidden="true" className={`inline-flex size-control-lg items-center justify-center self-start rounded-pill bg-background-subtle ${iconTone[tone]}`}>
              {icon}
            </span>
          )}
          <Stack gap="xs">
            <h1 ref={heading} id={titleId} tabIndex={-1} className="m-0 text-heading-md text-text-primary outline-none">
              {title}
            </h1>
            {description && <p className="m-0 text-body-md text-text-secondary">{description}</p>}
          </Stack>
          {before}
          {children}
          {footer}
        </Stack>
      </div>
    </Card>
  );

  if (!perchSrc) return card;
  return (
    <div data-slot="auth-perched" className="wds-auth-perched">
      {card}
      <img src={perchSrc} alt="" aria-hidden="true" draggable={false} data-slot="auth-perch" className="wds-auth-perch" />
    </div>
  );
}
