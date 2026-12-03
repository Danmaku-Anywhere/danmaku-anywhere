import {
  type FetchLike,
  HostNotAllowedError,
  isPrivateHost,
} from '@danmaku-anywhere/dango'
import {
  consumeSetCookies,
  getCookiesForHost,
} from '@/background/netRequest/cookieReplay'
import { setSessionHeader } from '@/background/netRequest/setSessionHeader'

function hostAllowed(host: string, allowedHosts: string[]): boolean {
  return allowedHosts.some((pattern) => {
    if (pattern === '*' || pattern === host) {
      return true
    }
    return pattern.startsWith('*.') && host.endsWith(pattern.slice(1))
  })
}

// The engine only vets the URL it asks for, and fetch() follows redirects on
// its own. A redirect may not leave the manifest's hosts, and may not move
// from a public host onto the local network. fetch() has already sent the
// redirected request by then; this only keeps its response from the pipeline.
function assertRedirectAllowed(
  input: string,
  finalUrl: string,
  allowedHosts: string[]
): void {
  if (finalUrl === '' || finalUrl === input) {
    return
  }
  const finalHost = new URL(finalUrl).hostname
  if (isPrivateHost(finalHost) && !isPrivateHost(new URL(input).hostname)) {
    throw new HostNotAllowedError('private-host-blocked', finalUrl)
  }
  if (!hostAllowed(finalHost, allowedHosts)) {
    throw new HostNotAllowedError('host-not-allowed', finalUrl)
  }
}

export function createManifestFetchLike(allowedHosts: string[]): FetchLike {
  return async (input, init) => {
    const res = await extensionFetchLike(input, init)
    assertRedirectAllowed(input, res.url, allowedHosts)
    return res
  }
}

// fetch() drops forbidden request headers, so rewriteHeaders steps use a
// short-lived DNR session rule. Captured cookies are also injected since
// Partitioned cookies are not auto-attached on service-worker fetch() calls.
export async function extensionFetchLike(
  input: string,
  init?: Parameters<FetchLike>[1]
): Promise<Awaited<ReturnType<FetchLike>> & { url: string }> {
  const rewrite = init?.rewriteHeaders
  let effectiveRewrite = rewrite

  try {
    const urlHost = new URL(input).hostname
    const capturedCookies = getCookiesForHost(urlHost)
    const hasCookie =
      rewrite && Object.keys(rewrite).some((k) => k.toLowerCase() === 'cookie')
    if (capturedCookies && !hasCookie) {
      effectiveRewrite = { ...rewrite, Cookie: capturedCookies }
    }
  } catch {
    // non-parseable URL: skip cookie injection
  }

  const dnr =
    effectiveRewrite && Object.keys(effectiveRewrite).length > 0
      ? await setSessionHeader(input, effectiveRewrite)
      : null
  try {
    const { rewriteHeaders: _, ...requestInit } = init ?? {}
    const res = await fetch(input, requestInit as RequestInit)
    const headers = new Map<string, string>()
    res.headers.forEach((value, key) => headers.set(key, value))
    if (!headers.has('set-cookie')) {
      // Try the final URL first; fall back to input if a redirect moved the response.
      let captured = consumeSetCookies(res.url)
      if (captured === null && input !== res.url) {
        captured = consumeSetCookies(input)
      }
      if (captured !== null) {
        headers.set('set-cookie', captured)
      }
    }
    return {
      url: res.url,
      status: res.status,
      text: () => res.text(),
      bytes: async () => new Uint8Array(await res.arrayBuffer()),
      headers,
    }
  } finally {
    if (dnr) {
      try {
        await dnr.removeRule()
      } catch (cleanupErr) {
        console.warn(
          'extensionFetchLike: failed to remove session rule:',
          cleanupErr
        )
      }
    }
  }
}
