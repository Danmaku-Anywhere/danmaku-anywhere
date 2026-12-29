const FALLBACK_ADDRESSES: Record<string, string[]> = {
  'https://api.danmaku.weeblify.app': [
    'https://danmaku-core.weeblify.app',
    'https://danmaku.weeblify.app/core',
  ],
  'https://api.danmaku-staging.weeblify.app': [
    'https://danmaku-core-staging.weeblify.app',
    'https://danmaku-core-staging.weeblify.app/core',
  ],
}

export function getApiAddresses(): string[] {
  const main = import.meta.env.VITE_PROXY_URL
  if (!main) {
    return []
  }
  return [main, ...(FALLBACK_ADDRESSES[main] ?? [])]
}
