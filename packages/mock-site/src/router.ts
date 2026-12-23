import { useSyncExternalStore } from 'react'
import { featuredEpisode, watchPath } from './catalog'

export type Route =
  | { name: 'home' }
  | { name: 'series'; showId: string }
  | {
      name: 'watch'
      showId: string
      season: number
      episode: number
      part: number
    }
  | { name: 'notFound' }

export const NAVIGATE_EVENT = 'mock-site:navigate'

// A preview link opens on an episode, so reviewers land where the extension
// has something to do.
export function landingPath(pathname: string): string | undefined {
  if (pathname === '/') {
    return watchPath(featuredEpisode())
  }
  return undefined
}

function parseNumber(part: string): number | undefined {
  return /^[1-9]\d*$/.test(part) ? Number(part) : undefined
}

export function parseRoute(pathname: string): Route {
  const parts = pathname.split('/').filter(Boolean)
  if (parts.length === 0 || (parts[0] === 'home' && parts.length === 1)) {
    return { name: 'home' }
  }
  if (parts[0] === 'series' && parts.length === 2) {
    return { name: 'series', showId: parts[1] }
  }
  if (parts[0] === 'watch' && (parts.length === 4 || parts.length === 5)) {
    const season = parseNumber(parts[2])
    const episode = parseNumber(parts[3])
    const part = parseNumber(parts[4] ?? '1')
    if (season && episode && part) {
      return { name: 'watch', showId: parts[1], season, episode, part }
    }
  }
  return { name: 'notFound' }
}

export function navigate(path: string) {
  if (path === location.pathname) {
    return
  }
  history.pushState(null, '', path + location.search)
  window.dispatchEvent(new Event(NAVIGATE_EVENT))
  document.querySelector('.ms-root')?.scrollIntoView()
}

function subscribe(onChange: () => void) {
  window.addEventListener('popstate', onChange)
  window.addEventListener(NAVIGATE_EVENT, onChange)
  return () => {
    window.removeEventListener('popstate', onChange)
    window.removeEventListener(NAVIGATE_EVENT, onChange)
  }
}

function getPathname() {
  return location.pathname
}

export function usePathname(): string {
  return useSyncExternalStore(subscribe, getPathname)
}
