import { describe, expect, it } from 'vitest'
import {
  clampChipBottom,
  dropChip,
} from '@/content/player/densityPlot/chipPosition'

describe('dropChip', () => {
  it('docks to the side the pointer is nearer, at the pointer height', () => {
    expect(dropChip(100, 400, 960, 540, 24)).toEqual({
      side: 'left',
      bottom: 128,
    })
    expect(dropChip(700, 100, 960, 540, 24)).toEqual({
      side: 'right',
      bottom: 428,
    })
  })

  it('keeps the chip inside the player', () => {
    expect(dropChip(10, 600, 960, 540, 24)).toEqual({ side: 'left', bottom: 4 })
    expect(dropChip(10, -50, 960, 540, 24)).toEqual({
      side: 'left',
      bottom: 512,
    })
  })
})

describe('clampChipBottom', () => {
  it('pulls a saved position back into a smaller player', () => {
    expect(clampChipBottom(500, 300, 24)).toBe(272)
  })
})
