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

export type RestoreTarget =
  | { kind: 'none' }
  | { kind: 'invalid' }
  | { kind: 'restore'; path: string }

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

export interface RestoreOptions {
  routes: RouteObject[]
  defaultRoute: string
  now: number
  maxIdleMs: number
}

export function resolveRestoreTarget(
  persisted: unknown,
  { routes, defaultRoute, now, maxIdleMs }: RestoreOptions
): RestoreTarget {
  if (!isPersistedPopupRoute(persisted)) {
    return { kind: 'none' }
  }
  if (now - persisted.lastSeenAt > maxIdleMs) {
    return { kind: 'none' }
  }
  const { path: persistedPath } = persisted
  if (
    persistedPath === '' ||
    persistedPath === '/' ||
    persistedPath === defaultRoute
  ) {
    return { kind: 'none' }
  }
  const matches = matchRoutes(routes, persistedPath)
  if (!matches) {
    return { kind: 'invalid' }
  }
  const handle = matches[matches.length - 1].route.handle as
    | PopupRouteHandle
    | undefined
  const path = handle?.restoreTo ?? persistedPath
  if (path === defaultRoute) {
    return { kind: 'none' }
  }
  return { kind: 'restore', path }
}
