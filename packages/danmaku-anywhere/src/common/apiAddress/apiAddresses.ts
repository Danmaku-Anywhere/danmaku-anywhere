const FALLBACK_ADDRESSES: Record<string, string[]> = {
  'https://api.danmaku.weeblify.app': [
    'https://danmaku-api.weeblify.app',
    'https://danmaku.weeblify.app/api',
  ],
  'https://api.danmaku-staging.weeblify.app': [
    'https://danmaku-api-staging.weeblify.app',
    'https://danmaku-api-staging.weeblify.app/api',
  ],
}

export function getApiAddresses(): string[] {
  const main = import.meta.env.VITE_PROXY_URL
  if (!main) {
    return []
  }
  return [main, ...(FALLBACK_ADDRESSES[main] ?? [])]
}
