import { beforeEach, describe, expect, it, vi } from 'vitest'
import { installFakePlatform } from '@/tests/platform/createFakePlatform'
import { silentLogger } from '@/tests/silentLogger'
import { NetRequestManager } from './NetrequestManager'

async function install(existingRuleIds: number[] = []) {
  const platform = installFakePlatform()
  platform.declarativeNetRequest.dynamicRules = existingRuleIds.map((id) => ({
    id,
    action: { type: 'block' },
    condition: { urlFilter: '|https://old.example/' },
  }))
  new NetRequestManager(silentLogger).setup()
  await platform.runtime.onInstalled.dispatch({
    reason: 'update',
    previousVersion: '1.7.0',
  })
  return platform.declarativeNetRequest.dynamicRules
}

describe('NetRequestManager', () => {
  beforeEach(() => {
    vi.stubEnv('VITE_PROXY_ORIGIN', 'https://danmaku.weeblify.app')
  })

  it('sets the trusted origin on every address, and on no other page of the website', async () => {
    vi.stubEnv('VITE_PROXY_URL', 'https://api.danmaku.weeblify.app')

    const rules = await install([3, 5, 6])

    expect(rules.map((rule) => rule.condition.urlFilter)).toEqual([
      '|https://api.danmaku.weeblify.app/',
      '|https://danmaku-core.weeblify.app/',
      '|https://danmaku.weeblify.app/core/',
    ])
    for (const rule of rules) {
      expect(rule.action.requestHeaders).toContainEqual({
        header: 'Origin',
        operation: 'set',
        value: 'https://danmaku.weeblify.app',
      })
    }
  })

  it('clears the rules of a build that had more addresses', async () => {
    vi.stubEnv('VITE_PROXY_URL', 'https://api.danmaku.test')

    const rules = await install([3, 5, 6])

    expect(rules.map((rule) => rule.condition.urlFilter)).toEqual([
      '|https://api.danmaku.test/',
    ])
  })
})
