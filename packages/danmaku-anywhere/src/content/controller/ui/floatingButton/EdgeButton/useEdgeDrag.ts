import { useDrag } from '@use-gesture/react'
import type { RefObject } from 'react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { BUTTON_INSET, getHomeCenter, toEdgePlace } from './edgeGeometry'
import { flyToEdge, type Point } from './edgeMotion'
import type { EdgePlace, EdgeSide } from './useEdgePlace'

// The layout effect below runs once per state object, so every change makes a
// new one, also when the phase stays the same.
type DragState =
  | { phase: 'still' }
  | { phase: 'dragging' }
  | { phase: 'flying'; releasedAt: Point }

interface EdgeDragOptions {
  hitAreaRef: RefObject<HTMLButtonElement | null>
  faceRef: RefObject<HTMLSpanElement | null>
  side: EdgeSide
  isOut: boolean
  reducedMotion: boolean
  onTap: () => void
  onGrab: () => void
  onDrop: (place: EdgePlace, pointer: Point) => void
}

export function useEdgeDrag({
  hitAreaRef,
  faceRef,
  side,
  isOut,
  reducedMotion,
  onTap,
  onGrab,
  onDrop,
}: EdgeDragOptions) {
  const [state, setState] = useState<DragState>({ phase: 'still' })
  const stopFlight = useRef<() => void>(undefined)
  const start = useRef<Point>({ x: 0, y: 0 })

  useLayoutEffect(() => {
    const hitArea = hitAreaRef.current
    const face = faceRef.current
    if (!hitArea || !face || state.phase === 'dragging') {
      return
    }
    hitArea.style.transform = ''
    if (state.phase === 'still') {
      return
    }
    const target = getHomeCenter(hitArea, side)
    stopFlight.current = flyToEdge({
      hitArea,
      face,
      from: {
        x: state.releasedAt.x - target.x,
        y: state.releasedAt.y - target.y,
      },
      push: side === 'left' ? -BUTTON_INSET : BUTTON_INSET,
      onLanded: () => setState({ phase: 'still' }),
    })
    return stopFlight.current
  }, [state])

  // Chromium looks for something to drag at the place of the press, where a
  // link or an image of the page shows up once the button has moved away.
  useEffect(() => {
    function preventNativeDrag(event: DragEvent) {
      if (hitAreaRef.current?.style.transform) {
        event.preventDefault()
      }
    }
    window.addEventListener('dragstart', preventNativeDrag, true)
    return () => {
      window.removeEventListener('dragstart', preventNativeDrag, true)
    }
  }, [])

  function grab(hitArea: HTMLElement, pointer: Point) {
    stopFlight.current?.()
    // The tab is too narrow to keep hold of where it was grabbed, so the
    // button centers on the pointer instead.
    const keepsGrip = isOut && state.phase === 'still'
    start.current = keepsGrip ? getHomeCenter(hitArea, side) : pointer
    onGrab()
    setState({ phase: 'dragging' })
  }

  function release(center: Point, pointer: Point) {
    onDrop(toEdgePlace(center), pointer)
    if (reducedMotion) {
      setState({ phase: 'still' })
      return
    }
    setState({ phase: 'flying', releasedAt: center })
  }

  const bind = useDrag(
    ({
      first,
      last,
      tap,
      event,
      xy: [x, y],
      initial: [initialX, initialY],
    }) => {
      const hitArea = hitAreaRef.current
      if (!hitArea) {
        return
      }
      if (tap) {
        setState((current) =>
          current.phase === 'dragging' ? { phase: 'still' } : current
        )
        // A press the browser takes over also ends as a tap.
        if (event.type === 'pointerup') {
          onTap()
        }
        return
      }
      if (first) {
        grab(hitArea, { x: initialX, y: initialY })
      }
      const center = {
        x: start.current.x + x - initialX,
        y: start.current.y + y - initialY,
      }
      if (last) {
        release(center, { x, y })
        return
      }
      hitArea.style.transform = ''
      const home = getHomeCenter(hitArea, side)
      const dx = center.x - home.x
      const dy = center.y - home.y
      hitArea.style.transform = `translate(${dx}px, ${dy}px)`
    },
    { filterTaps: true, pointer: { keys: false } }
  )

  return { bind, phase: state.phase }
}
