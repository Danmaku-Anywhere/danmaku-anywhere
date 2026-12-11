import { matchRoutes, type RouteObject } from 'react-router'

export interface PopupRouteHandle {
  // Where a reopened popup lands instead of this route. Set on routes whose
  // page reads state that does not outlive the popup.
  restoreTo?: string
}

export interface PersistedPopupRoute {
  path: string
  lastSeenAt: number
}

export const RESTORE_MAX_IDLE_MS = 2 * 60 * 1000

// A popup opened at a specific route (popup.html#/options, or a page reopened
// in its own tab) shows that route, not the one from the last session.
export function hasExplicitRoute(hash: string): boolean {
  return hash !== '' && hash !== '#' && hash !== '#/'
}

function isPersistedPopupRoute(value: unknown): value is PersistedPopupRoute {
  if (typeof value !== 'object' || value === null) {
    return false
  }
  const { path, lastSeenAt } = value as Record<string, unknown>
  return typeof path === 'string' && typeof lastSeenAt === 'number'
}

// Returns the path a reopened popup should go to, or null to stay on the
// default route.
export function resolveRestoreTarget(
  persisted: unknown,
  routes: RouteObject[],
  defaultRoute: string,
  now: number
): string | null {
  if (!isPersistedPopupRoute(persisted)) {
    return null
  }
  if (now - persisted.lastSeenAt > RESTORE_MAX_IDLE_MS) {
    return null
  }
  const matches = matchRoutes(routes, persisted.path)
  if (!matches) {
    return null
  }
  const handle = matches[matches.length - 1].route.handle as
    | PopupRouteHandle
    | undefined
  const path = handle?.restoreTo ?? persisted.path
  if (path === '' || path === '/' || path === defaultRoute) {
    return null
  }
  return path
}
