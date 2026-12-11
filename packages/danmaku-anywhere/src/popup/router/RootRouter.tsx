import { useEffect, useRef } from 'react'
import { RouterProvider } from 'react-router/dom'
import { getStorageArea } from '@/common/storage/getStorageArea'
import { isDetachedWindow } from '@/popup/utils/isDetachedWindow'
import { getAncestorPaths } from './getAncestorPaths'
import {
  hasExplicitRoute,
  type PersistedPopupRoute,
  resolveRestoreTarget,
} from './resolveRestoreTarget'
import {
  INITIAL_HASH,
  POPUP_DEFAULT_ROUTE,
  POPUP_LAST_SEEN_INTERVAL_MS,
  POPUP_RESTORE_MAX_IDLE_MS,
  POPUP_ROUTE_STORAGE_KEY,
  router,
  routes,
} from './router'

// PUSH each ancestor of the persisted route on top of /mount so back walks
// through them instead of dead-ending. openGate fires before the final
// navigate (so its settled state persists) and again in finally (so
// early-return paths still resume persistence). An aborted run leaves the
// gate to the run that replaced it.
async function restoreRoute(
  signal: AbortSignal,
  openGate: () => void
): Promise<void> {
  const storage = getStorageArea('session')
  try {
    const data = await storage.get(POPUP_ROUTE_STORAGE_KEY).catch(() => null)
    if (signal.aborted) {
      return
    }
    const target = resolveRestoreTarget(data?.[POPUP_ROUTE_STORAGE_KEY], {
      routes,
      defaultRoute: POPUP_DEFAULT_ROUTE,
      now: Date.now(),
      maxIdleMs: POPUP_RESTORE_MAX_IDLE_MS,
    })
    if (target.kind === 'invalid') {
      void storage.remove(POPUP_ROUTE_STORAGE_KEY).catch(() => undefined)
      return
    }
    if (target.kind === 'none') {
      return
    }
    const ancestors = getAncestorPaths(target.path, routes, POPUP_DEFAULT_ROUTE)
    for (const ancestor of ancestors) {
      if (signal.aborted) {
        return
      }
      await router.navigate(ancestor)
    }
    if (signal.aborted) {
      return
    }
    openGate()
    await router.navigate(target.path)
  } finally {
    if (!signal.aborted) {
      openGate()
    }
  }
}

function persistCurrentRoute(): void {
  const { pathname, search, hash } = router.state.location
  const path = `${pathname}${search}${hash}`
  if (path === '/') {
    return
  }
  const value: PersistedPopupRoute = { path, lastSeenAt: Date.now() }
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
      persistCurrentRoute()
    })
    // The popup is torn down without a reliable unload event, so a periodic
    // write is what tells the next open how long the popup has been closed.
    const interval = setInterval(() => {
      if (restored.current) {
        persistCurrentRoute()
      }
    }, POPUP_LAST_SEEN_INTERVAL_MS)
    return () => {
      unsubscribe()
      clearInterval(interval)
    }
  }, [])

  useEffect(() => {
    if (isDetachedWindow()) {
      return
    }
    function openGate() {
      if (restored.current) {
        return
      }
      restored.current = true
      persistCurrentRoute()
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
