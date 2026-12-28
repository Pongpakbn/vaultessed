'use client';
import { createContext, use, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { AUTH_LANGUAGE_COOKIE, parseLang } from '@pongpakbn/auth/core';
import type { AuthLang } from '@pongpakbn/auth/core';
import { translate } from './messages';

export interface AuthI18nValue {
  lang: AuthLang;
  setLang(lang: AuthLang): void;
  t(key: string, vars?: Record<string, string | number>): string;
}

const AuthI18nContext = createContext<AuthI18nValue | null>(null);

export interface AuthI18nProviderProps {
  lang?: AuthLang;
  children: ReactNode;
  /** Persist the choice in a cookie so the next server render matches. */
  persist?: boolean;
}

export function AuthI18nProvider({ lang: initial = 'en', children, persist = true }: AuthI18nProviderProps) {
  const [lang, setLangState] = useState<AuthLang>(parseLang(initial));

  useEffect(() => {
    setLangState(parseLang(initial));
  }, [initial]);

  useEffect(() => {
    const previous = document.documentElement.lang;
    document.documentElement.lang = lang;
    return () => {
      document.documentElement.lang = previous;
    };
  }, [lang]);

  const setLang = useCallback((next: AuthLang) => {
    setLangState(next);
    if (persist && typeof document !== 'undefined') {
      document.cookie = `${AUTH_LANGUAGE_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
    }
  }, [persist]);

  const value = useMemo<AuthI18nValue>(() => ({ lang, setLang, t: (key, vars) => translate(lang, key, vars) }), [lang, setLang]);
  return <AuthI18nContext value={value}>{children}</AuthI18nContext>;
}

export function useAuthI18n(): AuthI18nValue {
  const context = use(AuthI18nContext);
  if (context) return context;
  return { lang: 'en', setLang: () => {}, t: (key, vars) => translate('en', key, vars) };
}
