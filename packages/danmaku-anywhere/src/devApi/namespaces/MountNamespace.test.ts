import { describe, expect, it, vi } from 'vitest'
import { backgroundContainerModule } from '@/background/ioc'
import { DanmakuService } from '@/background/services/persistence/DanmakuService'
import { createTestContainer } from '@/tests/createTestContainer'
import { installFakePlatform } from '@/tests/platform/createFakePlatform'
import { createFakeTab } from '@/tests/platform/createFakeTab'
import { createFakeTabsApi } from '@/tests/platform/createFakeTabsApi'
import { buildRegistry } from '../registry'
import { MountNamespace } from './MountNamespace'

// lint-specs-allow-unused-mock: MountNamespace imports ScriptingManager for its script id, and ScriptingManager imports the content script paths, which only the crx plugin can resolve
vi.mock('@/content/controller?script', () => {
  return { default: 'controller.js' }
})
// lint-specs-allow-unused-mock: imported by ScriptingManager, as above
vi.mock('@/content/shadowHook/index.iife?script', () => {
  return { default: 'shadowHook.iife.js' }
})

/**
 * The dev API mounts a custom episode and unmounts danmaku by sending the
 * controller the same RPC the popup sends, to the given tab or the active one,
 * once the controller answers. Only "not listening yet" errors are waited out.
 * An unknown episode id is refused without messaging the tab, and the writes
 * stay gated out of preview builds.
 */

const episode = {
  id: 7,
  provider: 'Custom',
  title: 'Dense',
  commentCount: 3,
  schemaVersion: 4,
  timeUpdated: 0,
}

function setup() {
  const tabs = createFakeTabsApi([
    createFakeTab({ id: 1, active: true }),
    createFakeTab({ id: 2, active: false }),
  ])
  tabs.sendMessage = async (tabId, message) => {
    tabs.sent.push({ tabId, message })
    return { state: 'success', output: undefined, context: {} }
  }
  installFakePlatform({ tabs })
  const namespace = createTestContainer(
    [backgroundContainerModule],
    [
      {
        identifier: DanmakuService,
        value: {
          filterCustomLite: async ({ ids }: { ids: number[] }) =>
            ids.includes(episode.id) ? [episode] : [],
        },
      },
    ]
  ).get(MountNamespace)
  return { tabs, registry: buildRegistry([namespace], { env: 'dev' }) }
}

describe('MountNamespace writes', () => {
  it('mounts a custom episode on the active tab through the controller', async () => {
    const { tabs, registry } = setup()

    await registry.dispatch('mount', 'mountCustom', [7])

    expect(tabs.sent.map((sent) => sent.message)).toEqual([
      { method: 'ping' },
      { method: 'danmakuMount', input: [episode] },
    ])
    expect(tabs.sent.every((sent) => sent.tabId === 1)).toBe(true)
  })

  it('unmounts on the given tab', async () => {
    const { tabs, registry } = setup()

    await registry.dispatch('mount', 'unmount', [2])

    expect(tabs.sent).toEqual([
      { tabId: 2, message: { method: 'ping' } },
      { tabId: 2, message: { method: 'danmakuUnmount' } },
    ])
  })

  it('waits for the controller to start listening before mounting', async () => {
    const { tabs, registry } = setup()
    const answer = tabs.sendMessage
    let listening = false
    tabs.sendMessage = async (tabId, message) => {
      if (!listening) {
        throw new Error('Receiving end does not exist.')
      }
      return answer(tabId, message)
    }
    setTimeout(() => {
      listening = true
    }, 250)

    await registry.dispatch('mount', 'mountCustom', [7])

    expect(tabs.sent.map((sent) => sent.message)).toEqual([
      { method: 'ping' },
      { method: 'danmakuMount', input: [episode] },
    ])
  })

  it('fails at once on an error that waiting will not fix', async () => {
    const { tabs, registry } = setup()
    let attempts = 0
    tabs.sendMessage = async () => {
      attempts += 1
      throw new Error('No tab with id: 1.')
    }

    await expect(
      registry.dispatch('mount', 'mountCustom', [7])
    ).rejects.toThrow('No tab with id: 1.')
    expect(attempts).toBe(1)
  })

  it('gives up on a controller that never answers, saying why', async () => {
    vi.useFakeTimers()
    const { tabs, registry } = setup()
    tabs.sendMessage = async () => {
      throw new Error('Receiving end does not exist.')
    }

    const mounting = registry.dispatch('mount', 'mountCustom', [7])
    const settled = expect(mounting).rejects.toThrow(
      'the controller on tab 1 did not answer: Receiving end does not exist.'
    )
    await vi.advanceTimersByTimeAsync(11_000)
    await settled
    vi.useRealTimers()
  })

  it('refuses an unknown episode without messaging the tab', async () => {
    const { tabs, registry } = setup()

    await expect(
      registry.dispatch('mount', 'mountCustom', [99])
    ).rejects.toThrow('no custom episode 99')
    expect(tabs.sent).toEqual([])
  })

  it('is gated out of preview builds', async () => {
    const { tabs } = setup()
    const namespace = createTestContainer(
      [backgroundContainerModule],
      [{ identifier: DanmakuService, value: {} }]
    ).get(MountNamespace)
    const preview = buildRegistry([namespace], { env: 'preview' })

    await expect(preview.dispatch('mount', 'mountCustom', [7])).rejects.toThrow(
      'gated out by env=preview'
    )
    expect(tabs.sent).toEqual([])
  })
})
