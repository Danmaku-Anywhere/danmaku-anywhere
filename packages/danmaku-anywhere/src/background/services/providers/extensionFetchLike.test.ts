import { afterEach, describe, expect, it, vi } from 'vitest'
import { container } from '@/background/ioc'
import { ApiAddressService } from '@/common/apiAddress/ApiAddressService'
import { ExtensionOptionsService } from '@/common/options/extensionOptions/service'
import { stubApiNetwork } from '@/tests/fakeApiNetwork'
import { installFakePlatform } from '@/tests/platform/createFakePlatform'
import { silentLogger } from '@/tests/silentLogger'
import { extensionFetchLike } from './extensionFetchLike'

function stubFetch(finalUrl: string) {
  const fetchMock = vi.fn(async () => {
    return {
      status: 200,
      url: finalUrl,
      headers: new Headers(),
      text: async () => 'ok',
      arrayBuffer: async () => new ArrayBuffer(0),
    }
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('extensionFetchLike', () => {
  it('refuses a request to a blocked host without sending it', async () => {
    const fetchMock = stubFetch('https://www.bilibili.com/')

    await expect(
      extensionFetchLike('https://www.bilibili.com/', {})
    ).rejects.toThrow(/not allowed/)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('refuses a response that was redirected to a blocked host', async () => {
    stubFetch('https://cn-1.bilivideo.com/file')

    await expect(
      extensionFetchLike('https://example.com/file', {})
    ).rejects.toThrow(/not allowed/)
  })

  it('returns the response for an allowed host', async () => {
    stubFetch('https://example.com/file')

    const res = await extensionFetchLike('https://example.com/file', {})

    expect(res.status).toBe(200)
    expect(await res.text()).toBe('ok')
  })
})

describe('extensionFetchLike when the main API address is unreachable', () => {
  const MAIN = 'https://api.danmaku.weeblify.app'
  const SECOND = 'https://danmaku-core.weeblify.app'
  const WEBSITE = 'https://danmaku.weeblify.app/core'
  const CUSTOM = 'https://dandan.example.com'

  function setup() {
    vi.stubEnv('VITE_PROXY_URL', MAIN)
    container
      .rebind(ApiAddressService)
      .toConstantValue(new ApiAddressService(silentLogger))
    return stubApiNetwork({
      [MAIN]: 'refuses',
      [SECOND]: 'up',
      [WEBSITE]: 'up',
    })
  }

  it('sends a DanDanPlay request to the next address and a custom server as it is', async () => {
    const network = setup()

    await extensionFetchLike(`${MAIN}/ddp/v1?path=a`, {})
    await extensionFetchLike(`${CUSTOM}/api/v2/comment/1`, {})

    expect(network.urls()).toEqual([
      `${MAIN}/ddp/v1?path=a`,
      `${SECOND}/ddp/v1?path=a`,
      `${CUSTOM}/api/v2/comment/1`,
    ])
  })

  it('sets rewritten headers for the address each request goes to', async () => {
    setup()
    container
      .rebind(ExtensionOptionsService)
      .toConstantValue({ get: async () => ({}) } as ExtensionOptionsService)
    const { declarativeNetRequest } = installFakePlatform()
    const update = vi.spyOn(declarativeNetRequest, 'updateSessionRules')

    await extensionFetchLike(`${MAIN}/ddp/v1`, {
      rewriteHeaders: { Referer: 'https://example.com' },
    })

    const matched = update.mock.calls.flatMap(([{ addRules = [] }]) =>
      addRules.map((rule) => rule.condition.urlFilter)
    )
    expect(matched).toEqual([`|${MAIN}/ddp/v1`, `|${SECOND}/ddp/v1`])
    expect(declarativeNetRequest.sessionRules).toEqual([])
  })
})
