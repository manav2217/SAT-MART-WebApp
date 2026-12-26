import { describe, expect, it } from 'vitest'
import { indiaMobile, showPhone } from './phone'

describe('Indian mobile numbers', () => {
  it.each([
    ['9876543210', '+919876543210'],
    [' 98765 43210 ', '+919876543210'],
    ['098765-43210', '+919876543210'],
    ['+91 98765 43210', '+919876543210'],
    ['919876543210', '+919876543210'],
  ])('reads %j', (input, expected) => {
    expect(indiaMobile(input)).toBe(expected)
  })

  it.each(['', '98765', '0792345678', '5876543210', 'asha@example.in', '+1 415 555 0100'])(
    'refuses %j',
    (input) => {
      expect(indiaMobile(input)).toBeNull()
    },
  )

  it('shows a number in groups', () => {
    expect(showPhone('919876543210')).toBe('+91 98765 43210')
    expect(showPhone('something else')).toBe('something else')
  })
})
