import { describe, expect, it } from 'vitest'
import { parsePincodes } from './Settings'

describe('parsePincodes', () => {
  it('takes commas, spaces and new lines, and drops repeats', () => {
    expect(parsePincodes('388001, 388120\n388001  388121,')).toEqual(['388001', '388120', '388121'])
  })

  it('is an empty list when nothing is typed: delivery everywhere', () => {
    expect(parsePincodes('  ')).toEqual([])
  })

  it('refuses the whole list when one entry is not a pincode', () => {
    for (const text of ['38800', '3880011', '388001, anand', '388 001']) {
      expect(parsePincodes(text), text).toBeNull()
    }
  })
})
