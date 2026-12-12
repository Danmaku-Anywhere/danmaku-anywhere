export type ChipSide = 'left' | 'right'

export interface ChipPosition {
  side: ChipSide
  /** Distance from the bottom of the player to the bottom of the chip, in px. */
  bottom: number
}

const EDGE_GAP = 4
const UNMEASURED: ChipPosition = { side: 'left', bottom: 64 }

/**
 * Where the chip sits in a player `height` px tall: where it was dropped, or
 * halfway up the left edge until it is moved.
 */
export function resolveChipPosition(
  saved: ChipPosition | null,
  height: number,
  chipHeight: number
): ChipPosition {
  if (height <= 0 || chipHeight <= 0) {
    return saved ?? UNMEASURED
  }
  if (!saved) {
    return {
      side: 'left',
      bottom: clampChipBottom((height - chipHeight) / 2, height, chipHeight),
    }
  }
  return { ...saved, bottom: clampChipBottom(saved.bottom, height, chipHeight) }
}

/**
 * Where a chip dropped at (x, y) in a player `width` by `height` px lands: on
 * whichever side the pointer is nearer, at the pointer's height, kept inside
 * the player.
 */
export function dropChip(
  x: number,
  y: number,
  width: number,
  height: number,
  chipHeight: number
): ChipPosition {
  const side: ChipSide = x > width / 2 ? 'right' : 'left'
  return {
    side,
    bottom: clampChipBottom(height - y - chipHeight / 2, height, chipHeight),
  }
}

export function clampChipBottom(
  bottom: number,
  height: number,
  chipHeight: number
): number {
  const max = Math.max(EDGE_GAP, height - chipHeight - EDGE_GAP)
  return Math.round(Math.min(max, Math.max(EDGE_GAP, bottom)))
}
