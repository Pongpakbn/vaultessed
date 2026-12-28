'use client';
// One layout for every auth screen: the form, centred, and nothing else. No navigation, no language or theme
// switches: the language comes from the host (English unless it passes lang="th") and light or dark follows the
// page. Built only from @/ds/ui components and token utilities.
//
// Card screens (sign-in and the other auth steps) get the faint two-cat background (AuthBackdrop); the account page
// (width "page") does not.
//
// The sign-in screens are the Workspace's, not the host's: they always render in the default brand, whichever brand the
// page around them uses. Light or dark still follows <html data-theme>, so the visitor's mode carries over.
import { useEffect, useSyncExternalStore, type ReactNode } from 'react';
import { AuthI18nProvider, useAuthI18n } from './provider';
import type { AuthLang } from '@pongpakbn/auth/core';
import { AuthBackdrop } from './auth-backdrop';

export interface AuthLayoutProps {
  children: ReactNode;
  lang?: AuthLang;
  /** Screen title for document.title; omit on a page that sets its own metadata. */
  title?: string;
  /** `card` is the narrow sign-in card; `page` is the settings width used by the account page. */
  width?: 'card' | 'page';
}

/** The brand every auth screen renders in. The token CSS selects on data-brand and data-theme on the same element. */
export const AUTH_BRAND = 'default';

type Mode = 'light' | 'dark';

function subscribeMode(onChange: () => void): () => void {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  return () => observer.disconnect();
}
const modeSnapshot = (): Mode => (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');
const serverMode = (): Mode => 'light';

/** The page's resolved mode, kept in sync with <html data-theme> (written by ThemeScript, ThemeProvider or the toggle). */
function usePageMode(): Mode {
  return useSyncExternalStore(subscribeMode, modeSnapshot, serverMode);
}

/**
 * Attributes that put an element in the auth theme (mono, page mode). Spread them on anything that renders through a
 * portal (Modal, Popover): portals sit under <body> and would otherwise take the page's brand from <html>.
 */
export function useAuthScope(): { 'data-brand': string; 'data-theme': Mode } {
  return { 'data-brand': AUTH_BRAND, 'data-theme': usePageMode() };
}

function AuthFrame({ children, title, width }: { children: ReactNode; title?: string; width: 'card' | 'page' }) {
  const { t } = useAuthI18n();

  useEffect(() => {
    if (title) document.title = t('auth.common.pageTitle', { screen: title });
  }, [title, t]);

  const scope = useAuthScope();

  return (
    <div {...scope} className="relative flex min-h-svh flex-col bg-background-canvas text-text-primary">
      {width === 'card' && <AuthBackdrop />}
      <main id="main" className={width === 'page' ? 'relative flex flex-1 flex-col px-layout-gutter py-layout-section' : 'relative flex flex-1 flex-col px-layout-gutter py-layout-section md:items-center md:justify-center'}>
        <div className={width === 'page' ? 'w-full max-w-(--wds-size-container-prose) md:mx-auto' : 'w-full max-w-(--wds-auth-card-width) md:mx-auto'}>{children}</div>
      </main>
    </div>
  );
}

export function AuthLayout({ children, lang = 'en', title, width = 'card' }: AuthLayoutProps) {
  return (
    <AuthI18nProvider lang={lang}>
      <AuthFrame title={title} width={width}>{children}</AuthFrame>
    </AuthI18nProvider>
  );
}
