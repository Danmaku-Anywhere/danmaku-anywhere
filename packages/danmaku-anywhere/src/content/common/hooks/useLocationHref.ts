import { useSyncExternalStore } from 'react'

const POLL_INTERVAL_MS = 1000

function subscribe(onChange: () => void): () => void {
  const { navigation } = window
  if (navigation) {
    navigation.addEventListener('currententrychange', onChange)
    return () => {
      navigation.removeEventListener('currententrychange', onChange)
    }
  }

  // Content scripts run in an isolated world, so patching history.pushState
  // here would never see the page's own calls. Without the Navigation API,
  // polling is the only way to notice them.
  window.addEventListener('popstate', onChange)
  const timer = setInterval(onChange, POLL_INTERVAL_MS)
  return () => {
    window.removeEventListener('popstate', onChange)
    clearInterval(timer)
  }
}

function getHref(): string {
  return window.location.href
}

export function useLocationHref(): string {
  return useSyncExternalStore(subscribe, getHref)
}
