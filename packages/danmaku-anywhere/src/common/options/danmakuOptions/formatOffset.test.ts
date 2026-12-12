import { describe, expect, it } from 'vitest'
import { formatOffset } from './formatOffset'

describe('formatOffset', () => {
  it('shows milliseconds under a second', () => {
    expect(formatOffset(0)).toBe('0ms')
    expect(formatOffset(250)).toBe('+250ms')
    expect(formatOffset(-250)).toBe('-250ms')
  })

  it('shows seconds under a minute', () => {
    expect(formatOffset(1500)).toBe('+1.5s')
    expect(formatOffset(-59990)).toBe('-59.99s')
  })

  it('shows minutes and seconds from a minute up', () => {
    expect(formatOffset(60000)).toBe('+1:00')
    expect(formatOffset(65005)).toBe('+1:05.005')
    expect(formatOffset(-312450)).toBe('-5:12.45')
    expect(formatOffset(3600000)).toBe('+60:00')
  })
})
