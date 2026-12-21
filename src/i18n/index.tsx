/**
 * The dashboard in English or Gujarati.
 *
 * Text is written in English where it is used, inside `t('…')`. In Gujarati,
 * `t` looks the English up in `gu.ts`; anything not found there stays
 * English. `i18n.test.ts` fails when a `t('…')` or `msg('…')` has no
 * Gujarati, so new text cannot be forgotten.
 *
 * Changing the language remounts the whole dashboard (see `LanguageRoot`),
 * so `t` can be a plain function, usable outside components too.
 */
import { Fragment, useSyncExternalStore, type ReactNode } from 'react'
import { gu } from './gu'

export type Lang = 'en' | 'gu'

export const LANGUAGES: { lang: Lang; label: string }[] = [
  { lang: 'en', label: 'English' },
  { lang: 'gu', label: 'ગુજરાતી' },
]

const STORAGE_KEY = 'dashboard.language'
const listeners = new Set<() => void>()

function saved(): Lang {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'gu' ? 'gu' : 'en'
  } catch {
    return 'en'
  }
}

let current: Lang = saved()

export function getLang(): Lang {
  return current
}

export function setLang(lang: Lang): void {
  current = lang
  try {
    localStorage.setItem(STORAGE_KEY, lang)
  } catch {
    // Private mode: the choice lasts until the page is closed.
  }
  document.documentElement.lang = lang
  for (const listener of listeners) listener()
}

/** For dates and numbers. */
export function locale(): string {
  return current === 'gu' ? 'gu-IN' : 'en-IN'
}

/**
 * The text in the chosen language. `{name}` is filled from `values`:
 * `t('Nothing matches "{search}"', { search })`.
 */
export function t(text: string, values?: Record<string, string | number>): string {
  const chosen = current === 'gu' ? (gu[text] ?? text) : text
  if (!values) return chosen
  return chosen.replace(/\{(\w+)\}/g, (whole, name: string) =>
    name in values ? String(values[name]) : whole,
  )
}

/** Marks English kept in a constant, to be shown later with `t(value)`. */
export function msg<T extends string>(text: T): T {
  return text
}

export function useLang(): Lang {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    getLang,
    getLang,
  )
}

/** Redraws everything below it when the language changes. */
export function LanguageRoot({ children }: { children: ReactNode }) {
  const lang = useLang()
  return <Fragment key={lang}>{children}</Fragment>
}

if (typeof document !== 'undefined') document.documentElement.lang = current
