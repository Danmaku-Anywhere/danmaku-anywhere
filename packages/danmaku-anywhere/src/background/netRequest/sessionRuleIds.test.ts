import { setRequestHeaderRule } from '@danmaku-anywhere/web-scraper'
import { beforeEach, describe, expect, it } from 'vitest'
import {
  createFakeNetRequestApi,
  type FakeNetRequestApi,
} from '@/tests/platform/createFakeNetRequestApi'
import { installFakePlatform } from '@/tests/platform/createFakePlatform'
import { addSessionRule } from './sessionRules'
import { setMediaCorsRule } from './setMediaCorsRule'

describe('session rule ids', () => {
  let netRequest: FakeNetRequestApi

  beforeEach(() => {
    netRequest = createFakeNetRequestApi()
    installFakePlatform({ declarativeNetRequest: netRequest })
  })

  it('never hands the same id to header rules and media CORS rules added concurrently', async () => {
    await Promise.all([
      setRequestHeaderRule(
        netRequest,
        {
          url: 'https://a.example.com',
          referer: 'https://source.example.com',
        },
        1
      ),
      setMediaCorsRule('https://cdn.example.com/1.mp4'),
      setRequestHeaderRule(
        netRequest,
        {
          url: 'https://b.example.com',
          referer: 'https://source.example.com',
        },
        1
      ),
      setMediaCorsRule('https://cdn.example.com/2.mp4'),
    ])

    const ids = netRequest.sessionRules.map((r) => r.id)
    expect(ids).toHaveLength(4)
    expect(new Set(ids).size).toBe(4)
  })

  it('keeps allocating fresh ids after a header rule lands between session rules', async () => {
    await addSessionRule((id) => ({
      id,
      action: { type: 'modifyHeaders', requestHeaders: [] },
      condition: { urlFilter: '|https://one.example.com' },
    }))
    await setRequestHeaderRule(
      netRequest,
      {
        url: 'https://two.example.com',
        referer: 'https://source.example.com',
      },
      1
    )
    await setMediaCorsRule('https://cdn.example.com/3.mp4')

    expect(new Set(netRequest.sessionRules.map((r) => r.id)).size).toBe(3)
  })

  it('replaces the previous header rule for the same url', async () => {
    const rule = {
      url: 'https://same.example.com',
      referer: 'https://source.example.com',
    }
    await setRequestHeaderRule(netRequest, rule, 1)
    const firstId = netRequest.sessionRules[0].id
    await setRequestHeaderRule(netRequest, rule, 1)

    expect(netRequest.sessionRules).toHaveLength(1)
    expect(netRequest.sessionRules[0].id).toBeGreaterThan(firstId)
  })

  it('leaves rules it did not create in place when replacing a header rule', async () => {
    await setMediaCorsRule('https://cdn.example.com/video.mp4')
    await addSessionRule((id) => ({
      id,
      action: { type: 'modifyHeaders', requestHeaders: [] },
      condition: {
        urlFilter: '|https://cdn.example.com',
        resourceTypes: ['xmlhttprequest'],
      },
    }))
    await setRequestHeaderRule(
      netRequest,
      {
        url: 'https://cdn.example.com',
        referer: 'https://source.example.com',
      },
      1
    )
    await setRequestHeaderRule(
      netRequest,
      {
        url: 'https://cdn.example.com',
        referer: 'https://other.example.com',
      },
      1
    )

    expect(netRequest.sessionRules).toHaveLength(3)
    expect(
      netRequest.sessionRules.map((r) => r.condition.resourceTypes)
    ).toContainEqual(['media'])
    expect(
      netRequest.sessionRules.map((r) => r.condition.resourceTypes)
    ).toContainEqual(['xmlhttprequest'])
  })

  it('installs one header rule when two calls for the same url race', async () => {
    await Promise.all([
      setRequestHeaderRule(
        netRequest,
        {
          url: 'https://same.example.com',
          referer: 'https://a.example.com',
        },
        1
      ),
      setRequestHeaderRule(
        netRequest,
        {
          url: 'https://same.example.com',
          referer: 'https://b.example.com',
        },
        1
      ),
    ])

    expect(netRequest.sessionRules).toHaveLength(1)
  })
})

describe('header rules on Firefox', () => {
  const rule = {
    url: 'https://cdn.example.com',
    referer: 'https://source.example.com',
  }

  it('installs when told it runs on Firefox', async () => {
    const netRequest = createFakeNetRequestApi('firefox')

    await setRequestHeaderRule(netRequest, rule, 1, 'firefox')

    expect(netRequest.sessionRules).toHaveLength(1)
  })

  it('is rejected with the Chrome resource types, as Firefox does', async () => {
    const netRequest = createFakeNetRequestApi('firefox')

    await expect(
      setRequestHeaderRule(netRequest, rule, 1, 'chrome')
    ).rejects.toThrow('Invalid enumeration value "webtransport"')
    expect(netRequest.sessionRules).toEqual([])
  })
})
