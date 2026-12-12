import { useEffect, useRef } from 'react'
import { z } from 'zod'
import { readPageValue, writePageValue } from './pageStateStore'

const USER_SCROLL_EVENTS = ['wheel', 'touchstart', 'keydown', 'pointerdown']

const offsetSchema = z.number().nonnegative()

export function usePopupScrollPosition<T extends HTMLElement>(key: string) {
  const ref = useRef<T>(null)

  useEffect(() => {
    const element = ref.current
    if (!element) {
      return
    }
    const stateKey = `scroll.${key}`

    // The content usually renders after mount (search results load async), so
    // keep reapplying the saved offset as the content changes until it is
    // reached or the user scrolls on their own.
    const target = readPageValue(stateKey, offsetSchema, 0)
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
        writePageValue(stateKey, element.scrollTop)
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
