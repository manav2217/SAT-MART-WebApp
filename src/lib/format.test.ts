import { describe, expect, it } from 'vitest'
import { ago, fromPaise, qty, rupees, toPaise, weekday } from './format'

describe('rupees', () => {
  it('groups digits the Indian way and drops needless decimals', () => {
    expect(rupees(0)).toBe('₹0')
    expect(rupees(5400)).toBe('₹54')
    expect(rupees(2750)).toBe('₹27.5')
    expect(rupees(2755)).toBe('₹27.55')
    expect(rupees(12345650)).toBe('₹1,23,456.5')
    expect(rupees(-9900)).toBe('-₹99')
  })
})

describe('toPaise', () => {
  it('reads what people type', () => {
    expect(toPaise('27')).toBe(2700)
    expect(toPaise(' 27.5 ')).toBe(2750)
    expect(toPaise('₹1,250.05')).toBe(125005)
    expect(toPaise('0')).toBe(0)
  })

  it('is exact where floating point is not', () => {
    // 19.99 * 100 is 1998.9999999999998 in floating point.
    expect(toPaise('19.99')).toBe(1999)
    expect(toPaise('0.07')).toBe(7)
  })

  it('refuses what is not an amount', () => {
    for (const text of ['', 'abc', '-5', '1.234', '1.', '.5', '1e3', '12 rupees']) {
      expect(toPaise(text), text).toBeNull()
    }
  })

  it('round-trips with fromPaise', () => {
    for (const paise of [0, 7, 1999, 2750, 125005]) {
      expect(toPaise(fromPaise(paise))).toBe(paise)
    }
    expect(fromPaise(null)).toBe('')
    expect(fromPaise(undefined)).toBe('')
  })
})

describe('qty', () => {
  it('drops trailing zeros and leaves other text alone', () => {
    expect(qty('2.000')).toBe('2')
    expect(qty('0.250')).toBe('0.25')
    expect(qty(3)).toBe('3')
    expect(qty('a few')).toBe('a few')
  })
})

describe('times', () => {
  const now = new Date('2026-12-09T12:00:00Z')

  it('says how long ago in the words a person would use', () => {
    expect(ago('2026-12-09T11:59:40Z', now)).toBe('just now')
    expect(ago('2026-12-09T11:57:00Z', now)).toBe('3 min ago')
    expect(ago('2026-12-09T11:00:00Z', now)).toBe('1 h ago')
    expect(ago('2026-12-08T12:00:01Z', now)).toBe('23 h ago')
    expect(ago('2026-12-07T12:00:00Z', now)).toMatch(/7 Dec/)
  })

  it('reads a plain date as that day wherever the browser is', () => {
    expect(weekday('2026-12-09')).toBe('Wed 9')
    expect(weekday('2026-03-01')).toBe('Sun 1')
  })
})
