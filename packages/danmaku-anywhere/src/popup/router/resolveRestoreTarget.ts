import { matchRoutes, type RouteObject } from 'react-router'

export interface PopupRouteHandle {
  // Where a reopened popup lands instead of this route. Set on routes whose
  // page reads state that does not outlive the popup.
  restoreTo?: string
}

// A popup opened at a specific route (popup.html#/options, or a page reopened
// in its own tab) shows that route, not the one from the last session.
export function hasExplicitRoute(hash: string): boolean {
  return hash !== '' && hash !== '#' && hash !== '#/'
}

// Returns the path a reopened popup should go to, or null to stay on the
// default route.
export function resolveRestoreTarget(
  persistedPath: string,
  routes: RouteObject[],
  defaultRoute: string
): string | null {
  const matches = matchRoutes(routes, persistedPath)
  if (!matches) {
    return null
  }
  const handle = matches[matches.length - 1].route.handle as
    | PopupRouteHandle
    | undefined
  const path = handle?.restoreTo ?? persistedPath
  if (path === '' || path === '/' || path === defaultRoute) {
    return null
  }
  return path
}
