import { useEffect, useRef } from 'react'
import { RouterProvider } from 'react-router/dom'
import { getStorageArea } from '@/common/storage/getStorageArea'
import {
  getPageState,
  replacePageState,
} from '@/popup/pageState/pageStateStore'
import { isDetachedWindow } from '@/popup/utils/isDetachedWindow'
import { getAncestorPaths } from './getAncestorPaths'
import { type PopupSnapshot, readPopupSnapshot } from './popupSnapshot'
import { hasExplicitRoute, resolveRestoreTarget } from './resolveRestoreTarget'
import {
  INITIAL_HASH,
  POPUP_DEFAULT_ROUTE,
  POPUP_ROUTE_STORAGE_KEY,
  router,
  routes,
} from './router'

// PUSH each ancestor of the persisted route on top of /mount so back walks
// through them instead of dead-ending. An aborted run leaves the gate to the
// run that replaced it.
async function restoreRoute(
  signal: AbortSignal,
  openGate: () => void
): Promise<void> {
  try {
    const data = await getStorageArea('session')
      .get(POPUP_ROUTE_STORAGE_KEY)
      .catch(() => null)
    if (signal.aborted) {
      return
    }
    const snapshot = readPopupSnapshot(
      data?.[POPUP_ROUTE_STORAGE_KEY],
      Date.now()
    )
    if (snapshot === null) {
      return
    }
    // Pages read their state when they mount, so it goes back before the
    // restore navigates to them.
    replacePageState(snapshot.state ?? {})
    const target = resolveRestoreTarget(
      snapshot.path,
      routes,
      POPUP_DEFAULT_ROUTE
    )
    if (target === null) {
      return
    }
    const ancestors = getAncestorPaths(target, routes, POPUP_DEFAULT_ROUTE)
    for (const ancestor of ancestors) {
      if (signal.aborted) {
        return
      }
      await router.navigate(ancestor)
    }
    if (signal.aborted) {
      return
    }
    await router.navigate(target)
  } finally {
    if (!signal.aborted) {
      openGate()
    }
  }
}

function persistSnapshot(): void {
  const { pathname, search, hash } = router.state.location
  const path = `${pathname}${search}${hash}`
  if (path === '/') {
    return
  }
  const value: PopupSnapshot = {
    path,
    lastSeenAt: Date.now(),
    state: getPageState(),
  }
  void getStorageArea('session')
    .set({ [POPUP_ROUTE_STORAGE_KEY]: value })
    .catch(() => undefined)
}

export const RootRouter = () => {
  // Gate the persist subscriber so intermediate restore navigations don't
  // overwrite the persisted target.
  const restored = useRef(false)

  useEffect(() => {
    if (isDetachedWindow()) {
      return
    }
    const unsubscribe = router.subscribe((state) => {
      if (!restored.current) {
        return
      }
      if (state.navigation.state !== 'idle') {
        return
      }
      persistSnapshot()
    })
    // A write started while the popup closes can be lost. The writes on
    // navigation are the fallback, so a lost one only resets the popup sooner.
    const onPageHide = () => {
      if (restored.current) {
        persistSnapshot()
      }
    }
    window.addEventListener('pagehide', onPageHide)
    return () => {
      unsubscribe()
      window.removeEventListener('pagehide', onPageHide)
    }
  }, [])

  useEffect(() => {
    if (isDetachedWindow()) {
      return
    }
    function openGate() {
      restored.current = true
      persistSnapshot()
    }
    if (hasExplicitRoute(INITIAL_HASH)) {
      openGate()
      return
    }
    const ac = new AbortController()
    void restoreRoute(ac.signal, openGate)
    return () => {
      ac.abort()
    }
  }, [])

  return <RouterProvider router={router} />
}
