import { vi } from 'vitest'

/**
 * How an address behaves: `up` is our server, `slow` is our server taking ten
 * seconds over anything but the check, `hangs` never answers, `refuses` fails
 * at once, and `website` answers without being our server.
 */
export type AddressState = 'up' | 'slow' | 'hangs' | 'refuses' | 'website'

interface SentRequest {
  method: string
  url: string
}

export const SLOW_ANSWER_MS = 10_000

function rejectOnAbort(signal: AbortSignal | null | undefined) {
  return new Promise<never>((_, reject) => {
    if (signal?.aborted) {
      reject(signal.reason)
    }
    signal?.addEventListener('abort', () => reject(signal.reason))
  })
}

/** Stubs `fetch` with the given addresses. Any other URL answers normally. */
export function stubApiNetwork(
  initial: Record<string, AddressState>,
  respond: (url: string) => Response = () => new Response('ok')
) {
  const states = { ...initial }
  const sent: SentRequest[] = []
  const checked: string[] = []

  function findAddress(url: string): string | undefined {
    return Object.keys(states)
      .filter((address) => url.startsWith(`${address}/`))
      .sort((a, b) => b.length - a.length)
      .at(0)
  }

  async function answer(state: AddressState, url: string, isCheck: boolean) {
    if (state === 'hangs') {
      return new Promise<never>(() => undefined)
    }
    if (state === 'refuses') {
      throw new TypeError('Failed to fetch')
    }
    if (state === 'website') {
      return new Response('Not found', { status: 404 })
    }
    if (isCheck) {
      return new Response('{}', {
        status: 404,
        headers: { 'X-Powered-By': 'DanmakuAnywhere' },
      })
    }
    if (state === 'slow') {
      await new Promise((resolve) => setTimeout(resolve, SLOW_ANSWER_MS))
    }
    return respond(url)
  }

  const fetchMock = vi.fn<typeof fetch>((input, init) => {
    const url = String(input)
    const address = findAddress(url)
    const isCheck = url === `${address}/`
    if (isCheck) {
      checked.push(url)
    } else {
      sent.push({ method: init?.method ?? 'GET', url })
    }
    const state = address === undefined ? 'up' : states[address]
    return Promise.race([
      answer(state, url, isCheck),
      rejectOnAbort(init?.signal),
    ])
  })
  vi.stubGlobal('fetch', fetchMock)

  return {
    states,
    sent,
    checked,
    urls: () => sent.map(({ url }) => url),
  }
}
