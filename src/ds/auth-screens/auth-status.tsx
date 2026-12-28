'use client';
import type { ReactNode } from 'react';
import { Alert } from '@/ds/ui';
import { AuthCard, type AuthStatusTone } from './auth-card';
import { useAuthI18n } from './provider';

export interface AuthStatusProps {
  title: string;
  body: string;
  icon?: ReactNode;
  tone?: AuthStatusTone;
  actions?: ReactNode;
  hint?: string;
  referenceCode?: string;
  /** Status screens are page-level states: focus the heading after load. */
  focusTitle?: boolean;
  children?: ReactNode;
}

export function AuthStatus({ title, body, icon, tone = 'neutral', actions, hint, referenceCode, focusTitle = true, children }: AuthStatusProps) {
  const { t } = useAuthI18n();
  return (
    <AuthCard title={title} icon={icon} iconTone={tone} focusTitle={focusTitle}>
      <p className="m-0 text-body-md text-text-secondary">{body}</p>
      {hint && <p className="m-0 text-body-sm text-text-secondary">{hint}</p>}
      {children}
      {actions && <div className="flex flex-col gap-stack-sm">{actions}</div>}
      {referenceCode && (
        <p className="m-0 text-caption text-text-muted">
          {t('auth.common.referenceCode')}: <code className="select-all" lang="en">{referenceCode}</code>
        </p>
      )}
    </AuthCard>
  );
}

export function AuthInlineAlert({ tone, title, children }: { tone: 'danger' | 'warning' | 'info' | 'success'; title: string; children?: ReactNode }) {
  return (
    <Alert tone={tone} title={title} role={tone === 'info' || tone === 'success' ? 'status' : 'alert'}>
      {children}
    </Alert>
  );
}
