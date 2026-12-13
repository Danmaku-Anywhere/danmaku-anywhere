import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  createFakeNetRequestApi,
  type FakeNetRequestApi,
} from '@/tests/platform/createFakeNetRequestApi'
import { addSessionRule } from './sessionRules'
import { setMediaCorsRule } from './setMediaCorsRule'

/**
 * Covers the media CORS-bypass session rule: it injects `Access-Control-Allow-
 * Origin: *` as a response header and removes the request's `Origin` header on
 * the `media` resource type, scopes itself to the requesting tab when one is
 * known, removes cleanly, and draws ids from the same shared allocator so
 * concurrent rules never collide.
 */

describe('setMediaCorsRule', () => {
  let netRequest: FakeNetRequestApi

  beforeEach(() => {
    netRequest = createFakeNetRequestApi()
    vi.stubGlobal('chrome', { declarativeNetRequest: netRequest })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('adds a media ACAO response-header rule with no initiator restriction', async () => {
    const handle = await setMediaCorsRule(
      netRequest,
      'https://cdn.example.com/video.mp4'
    )
    expect(netRequest.sessionRules).toHaveLength(1)
    const rule = netRequest.sessionRules[0]
    expect(rule.action.type).toBe('modifyHeaders')
    expect(rule.action.responseHeaders).toEqual([
      { header: 'Access-Control-Allow-Origin', operation: 'set', value: '*' },
    ])
    expect(rule.action.requestHeaders).toEqual([
      { header: 'Origin', operation: 'remove' },
    ])
    expect(rule.condition.resourceTypes).toEqual(['media'])
    expect(rule.condition.urlFilter).toBe('|https://cdn.example.com/video.mp4')
    expect(rule.condition.initiatorDomains).toBeUndefined()
    expect(rule.condition.tabIds).toBeUndefined()

    await handle.removeRule()
    expect(netRequest.sessionRules).toHaveLength(0)
  })

  it('scopes the rule to the requesting tab when one is known', async () => {
    await setMediaCorsRule(netRequest, 'https://cdn.example.com/video.mp4', 42)

    expect(netRequest.sessionRules[0].condition.tabIds).toEqual([42])
  })

  it('removes the rule when the handle goes out of scope', async () => {
    {
      await using _ = await setMediaCorsRule(
        netRequest,
        'https://cdn.example.com/a.mp4'
      )
      expect(netRequest.sessionRules).toHaveLength(1)
    }
    expect(netRequest.sessionRules).toHaveLength(0)
  })

  it('draws collision-free ids from the shared allocator under concurrency', async () => {
    const handles = await Promise.all([
      setMediaCorsRule(netRequest, 'https://cdn.example.com/1.mp4'),
      addSessionRule(netRequest, (id) => ({
        id,
        action: { type: 'modifyHeaders', requestHeaders: [] },
        condition: { urlFilter: '|https://api.example.com/2' },
      })),
      setMediaCorsRule(netRequest, 'https://cdn.example.com/3.mp4'),
    ])
    const ids = netRequest.sessionRules.map((r) => r.id)
    expect(new Set(ids).size).toBe(3)
    await Promise.all(handles.map((h) => h.removeRule()))
    expect(netRequest.sessionRules).toHaveLength(0)
  })
})
