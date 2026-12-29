import type { FetchLike } from '@danmaku-anywhere/dango'
import {
  consumeSetCookies,
  getCookiesForHost,
} from '@/background/netRequest/cookieReplay'
import { setSessionHeader } from '@/background/netRequest/setSessionHeader'
import { ApiAddressService } from '@/common/apiAddress/ApiAddressService'
import { container } from '../../ioc'
import { isBlockedUrl } from './blockedHosts'

export const extensionFetchLike: FetchLike = (input, init) => {
  return container
    .get(ApiAddressService)
    .request(input, init ?? {}, (url, signal) => send(url, { ...init, signal }))
}

// fetch() drops forbidden request headers, so rewriteHeaders steps use a
// short-lived DNR session rule. Captured cookies are also injected since
// Partitioned cookies are not auto-attached on service-worker fetch() calls.
const send: FetchLike = async (input, init) => {
  if (isBlockedUrl(input)) {
    throw new Error(`Requests to ${new URL(input).hostname} are not allowed`)
  }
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
    if (res.url && isBlockedUrl(res.url)) {
      throw new Error(
        `Requests to ${new URL(res.url).hostname} are not allowed`
      )
    }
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
