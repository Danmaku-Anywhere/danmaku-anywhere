const BLOCKED_DOMAINS = [
  'bilibili.com',
  'biliapi.net',
  'biliapi.com',
  'hdslb.com',
  'bilivideo.com',
]

const HOSTNAME_PATTERN = /(?:[a-z0-9-]+\.)+[a-z][a-z0-9-]*/gi

export function isBlockedHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/\.$/, '')
  return BLOCKED_DOMAINS.some((domain) => {
    return host === domain || host.endsWith(`.${domain}`)
  })
}

export function isBlockedUrl(url: string): boolean {
  try {
    return isBlockedHost(new URL(url).hostname)
  } catch {
    return false
  }
}

// Manifests can name a host anywhere: the hosts list, URL templates, header
// values. Every string is scanned so a renamed manifest cannot slip through.
export function findBlockedHost(value: unknown): string | undefined {
  if (typeof value === 'string') {
    for (const match of value.matchAll(HOSTNAME_PATTERN)) {
      if (isBlockedHost(match[0])) {
        return match[0]
      }
    }
    return undefined
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = findBlockedHost(item)
      if (found) {
        return found
      }
    }
    return undefined
  }
  if (value !== null && typeof value === 'object') {
    return findBlockedHost(Object.values(value))
  }
  return undefined
}
