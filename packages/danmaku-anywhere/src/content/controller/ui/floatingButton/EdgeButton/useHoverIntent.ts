import type { PointerEvent } from 'react'
import { useEffect, useRef, useState } from 'react'
import { HOVER_IN_MS, HOVER_OUT_MS } from './edgeMotion'

export function useHoverIntent() {
  const [isHovered, setIsHovered] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)

  useEffect(() => {
    return () => clearTimeout(timer.current)
  }, [])

  function settle(next: boolean, delayMs: number) {
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setIsHovered(next), delayMs)
  }

  const hoverProps = {
    onPointerEnter: (event: PointerEvent) => {
      if (event.pointerType !== 'touch') {
        settle(true, HOVER_IN_MS)
      }
    },
    onPointerLeave: () => settle(false, HOVER_OUT_MS),
  }

  return { isHovered, hoverProps }
}
