import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { gu } from './gu'
import { setLang, t } from './index'

const SRC = join(__dirname, '..')

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return sources(path)
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : []
  })
}

/** Every English text written as t('…') or msg('…') in the dashboard. */
export function englishTexts(): Set<string> {
  const found = new Set<string>()
  const call = /\b(?:t|msg)\(\s*(?:'((?:\\.|[^'\\])*)'|"((?:\\.|[^"\\])*)")/g
  for (const file of sources(SRC)) {
    for (const match of readFileSync(file, 'utf8').matchAll(call)) {
      const text = match[1] ?? match[2] ?? ''
      found.add(text.replace(/\\(.)/g, '$1'))
    }
  }
  return found
}

describe('Gujarati', () => {
  afterEach(() => setLang('en'))

  it('has every text the dashboard shows', () => {
    const missing = [...englishTexts()].filter((text) => !(text in gu))
    expect(missing).toEqual([])
  })

  it('keeps the same {placeholders} as the English', () => {
    const names = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort()
    const wrong = Object.entries(gu).filter(([en, g]) => names(en).join() !== names(g).join())
    expect(wrong).toEqual([])
  })

  it('is shown once chosen, with values filled in', () => {
    expect(t('Orders')).toBe('Orders')
    setLang('gu')
    expect(t('Orders')).toBe(gu['Orders'])
    expect(t('{n} min ago', { n: 5 })).toContain('5')
    expect(t('Text nobody translated')).toBe('Text nobody translated')
  })
})
