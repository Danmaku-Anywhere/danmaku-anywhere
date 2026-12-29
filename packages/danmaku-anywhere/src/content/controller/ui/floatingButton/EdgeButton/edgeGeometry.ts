import type { PopoverVirtualElement } from '@mui/material'
import { createVirtualElement } from '@/common/utils/utils'
import {
  CONTROLLER_WINDOW_ANCHOR_GAP,
  CONTROLLER_WINDOW_DEFAULT_WIDTH,
} from '@/content/controller/ui/constants/size'
import type { Point } from './edgeMotion'
import type { EdgePlace, EdgeSide } from './useEdgePlace'

export const BUTTON_SIZE = 40
export const BUTTON_INSET = 7
export const TAB_WIDTH = 8
export const TAB_HEIGHT = 48

export const HIT_HEIGHT = 56
export const HIT_WIDTH = {
  out: BUTTON_SIZE + 2 * BUTTON_INSET,
  rest: 16,
  restTouch: 28,
}

const VIEWPORT_MARGIN = 8
const WINDOW_INSET = 56

export function hitAreaTop(y: number): string {
  const lowest = HIT_HEIGHT + VIEWPORT_MARGIN
  return `clamp(${VIEWPORT_MARGIN}px, calc(${y * 100}% - ${HIT_HEIGHT / 2}px), calc(100% - ${lowest}px))`
}

// Without the space a classic scrollbar takes, which window.innerWidth counts.
function getViewport() {
  const root = document.scrollingElement
  return {
    width: root?.clientWidth ?? window.innerWidth,
    height: root?.clientHeight ?? window.innerHeight,
  }
}

/** The center of the round button when it sits at the edge. */
export function getHomeCenter(hitArea: HTMLElement, side: EdgeSide): Point {
  const { left, right, top } = hitArea.getBoundingClientRect()
  const inset = HIT_WIDTH.out / 2
  return {
    x: side === 'left' ? left + inset : right - inset,
    y: top + HIT_HEIGHT / 2,
  }
}

export function toEdgePlace(center: Point): EdgePlace {
  const { width, height } = getViewport()
  return {
    side: center.x < width / 2 ? 'left' : 'right',
    y: center.y / height,
  }
}

export function isNearEdge(point: Point, side: EdgeSide): boolean {
  const distance = side === 'left' ? point.x : getViewport().width - point.x
  return distance <= HIT_WIDTH.out
}

/** Puts the window beside the button, their bottom edges level. */
export function getWindowAnchor(
  hitArea: HTMLElement,
  side: EdgeSide
): PopoverVirtualElement {
  const bottom = getHomeCenter(hitArea, side).y + BUTTON_SIZE / 2
  const x =
    side === 'left'
      ? WINDOW_INSET
      : getViewport().width - WINDOW_INSET - CONTROLLER_WINDOW_DEFAULT_WIDTH
  return createVirtualElement(x, bottom + CONTROLLER_WINDOW_ANCHOR_GAP)
}
