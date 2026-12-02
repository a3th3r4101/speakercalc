import { describe, expect, it } from 'vitest'
import { displayName, formatM } from './format'

describe('formatM', () => {
  it('shows metres to 2 decimal places', () => {
    expect(formatM(20)).toBe('20.00 m')
    expect(formatM(3.14159)).toBe('3.14 m')
  })
})

describe('displayName', () => {
  it('shows a blank name as (no name)', () => {
    expect(displayName('')).toBe('(no name)')
    expect(displayName('   ')).toBe('(no name)')
    expect(displayName('Main L')).toBe('Main L')
  })
})
