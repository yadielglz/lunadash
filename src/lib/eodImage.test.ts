import { describe, expect, it } from 'vitest'
import { compactMoney, goalGap } from './eodImage'

describe('compactMoney', () => {
  it('shortens without overstating', () => {
    expect(compactMoney(43_200)).toBe('$43.2K')
    expect(compactMoney(11_890)).toBe('$11.8K')
    expect(compactMoney(999_999)).toBe('$999.9K')
    expect(compactMoney(1_259_999)).toBe('$1.25M')
    expect(compactMoney(640.9)).toBe('$640')
    expect(compactMoney(-1_250)).toBe('-$1.2K')
  })
})

describe('goalGap', () => {
  const dollars = (value: number) => `$${value.toLocaleString('en-US')}`
  it('says how far a result is from its goal', () => {
    expect(goalGap(258_800, 304_000, dollars)).toBe('$45,200 to go')
    expect(goalGap(43_200, 38_000, dollars)).toBe('$5,200 over goal')
    expect(goalGap(70, 70, String)).toBe('Goal met')
    expect(goalGap(99.5, 100, dollars)).toBe('$1 to go')
  })
  it('does not call a missing goal met', () => {
    expect(goalGap(500, 0, dollars)).toBe('No goal set')
  })
})
