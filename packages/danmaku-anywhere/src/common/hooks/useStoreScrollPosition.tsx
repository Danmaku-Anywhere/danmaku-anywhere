import { useEffect, useRef } from 'react'

const scrollPositions: Map<string, number> = new Map()

export function getScrollPositions(): Record<string, number> {
  return Object.fromEntries(scrollPositions)
}

export function setScrollPositions(positions: Record<string, number>): void {
  for (const [key, top] of Object.entries(positions)) {
    scrollPositions.set(key, top)
  }
}

const USER_SCROLL_EVENTS = ['wheel', 'touchstart', 'keydown', 'pointerdown']

export const useStoreScrollPosition = <T extends HTMLElement>(key: string) => {
  const ref = useRef<T>(null)

  useEffect(() => {
    const element = ref.current
    if (!element) {
      return
    }

    // The content usually renders after mount (search results load async), so
    // keep reapplying the saved offset as the content changes until it is
    // reached or the user scrolls on their own.
    const target = scrollPositions.get(key) ?? 0
    let restoring = target > 0
    const observer = new MutationObserver(() => {
      tryRestore()
    })
    const stopRestoring = () => {
      restoring = false
      observer.disconnect()
    }
    const tryRestore = () => {
      element.scrollTop = target
      if (element.scrollTop >= target - 1) {
        stopRestoring()
      }
    }
    if (restoring) {
      observer.observe(element, { childList: true, subtree: true })
      tryRestore()
    }

    const onScroll = () => {
      if (!restoring) {
        scrollPositions.set(key, element.scrollTop)
      }
    }
    element.addEventListener('scroll', onScroll)
    for (const type of USER_SCROLL_EVENTS) {
      element.addEventListener(type, stopRestoring)
    }

    return () => {
      observer.disconnect()
      element.removeEventListener('scroll', onScroll)
      for (const type of USER_SCROLL_EVENTS) {
        element.removeEventListener(type, stopRestoring)
      }
    }
  }, [key])

  return ref
}
