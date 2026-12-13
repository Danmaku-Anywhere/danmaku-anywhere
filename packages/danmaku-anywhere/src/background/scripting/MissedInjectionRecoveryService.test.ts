import { Container } from 'inversify'
import { describe, expect, it, vi } from 'vitest'
import { LoggerSymbol } from '@/common/Logger'
import type { MountConfig } from '@/common/options/mountConfig/schema'
import { MountConfigService } from '@/common/options/mountConfig/service'
import { ScriptingApiSymbol } from '@/common/platform/ScriptingApi'
import { TabsApiSymbol } from '@/common/platform/TabsApi'
import { SHADOW_HOOK_MARKER } from '@/content/common/shadowDom/shadowHookMarker'
import {
  createFakeScriptingApi,
  runInjectedFunc,
} from '@/tests/platform/createFakeScriptingApi'
import { createFakeTab } from '@/tests/platform/createFakeTab'
import { createFakeTabsApi } from '@/tests/platform/createFakeTabsApi'
import { silentLogger } from '@/tests/silentLogger'
import { MissedInjectionRecoveryService } from './MissedInjectionRecoveryService'

vi.mock('@/content/controller?script', () => {
  return { default: 'controller.js' }
})
vi.mock('@/content/shadowHook/index.iife?script', () => {
  return { default: 'shadowHook.iife.js' }
})

/**
 * A page on an enabled site that loaded without the registered scripts gets
 * the shadow hook and the controller injected, in that order and once, both
 * for tabs already open when the worker starts and for pages that finish
 * loading later. Pages where the registered scripts ran, and pages on sites
 * that are not enabled, are left alone. Runs against fake tabs and scripting
 * APIs and asserts what was injected where.
 */

interface Tab {
  id: number
  url: string
  hooked: boolean
}

type Injection = { tabId: number; world: string; file: string }

const SITE = 'https://moviplayer.com/*'

function setup(tabs: Tab[], configs: Partial<MountConfig>[]) {
  const injections: Injection[] = []
  const tabsApi = createFakeTabsApi(
    tabs.map(({ id, url }) => createFakeTab({ id, url }))
  )
  const scripting = createFakeScriptingApi()
  scripting.executeScript = async (injection) => {
    const tab = tabs.find(({ id }) => id === injection.target.tabId)
    if (!tab) {
      throw new Error('No tab')
    }
    if (injection.func) {
      const marker = Symbol.for(SHADOW_HOOK_MARKER)
      if (tab.hooked) {
        Reflect.set(window, marker, true)
      } else {
        Reflect.deleteProperty(window, marker)
      }
      const result = await runInjectedFunc(injection)
      return [{ frameId: 0, documentId: '', result }]
    }
    for (const file of injection.files ?? []) {
      injections.push({
        tabId: tab.id,
        world: injection.world ?? 'ISOLATED',
        file,
      })
      if (file === 'shadowHook.iife.js') {
        tab.hooked = true
      }
    }
    return []
  }

  const container = new Container({ autobind: true })
  container.bind(LoggerSymbol).toConstantValue(silentLogger)
  container.bind(TabsApiSymbol).toConstantValue(tabsApi)
  container.bind(ScriptingApiSymbol).toConstantValue(scripting)
  container.bind<unknown>(MountConfigService).toConstantValue({
    getAll: async () => configs,
  })
  const recovery = container.get(MissedInjectionRecoveryService)

  function complete(tab: Tab) {
    void tabsApi.onUpdated.dispatch(
      tab.id,
      { status: 'complete' },
      createFakeTab({ id: tab.id, url: tab.url })
    )
  }

  return { recovery, injections, complete }
}

const missedInjections = (tabId: number): Injection[] => [
  { tabId, world: 'MAIN', file: 'shadowHook.iife.js' },
  { tabId, world: 'ISOLATED', file: 'controller.js' },
]

describe('MissedInjectionRecoveryService', () => {
  it('injects into open tabs on enabled sites that missed the registered scripts', async () => {
    const tabs = [
      { id: 1, url: 'https://moviplayer.com/watch/1', hooked: false },
      { id: 2, url: 'https://moviplayer.com/watch/2', hooked: true },
      { id: 3, url: 'https://other.com/watch/1', hooked: false },
    ]
    const { recovery, injections } = setup(tabs, [
      { enabled: true, patterns: [SITE] },
    ])

    await recovery.recoverOpenTabs()

    expect(injections).toEqual(missedInjections(1))
  })

  it('injects into a page that finishes loading without them, once', async () => {
    const tab = { id: 4, url: 'https://moviplayer.com/watch/4', hooked: false }
    const { recovery, injections, complete } = setup(
      [tab],
      [{ enabled: true, patterns: [SITE] }]
    )
    recovery.setup()

    complete(tab)
    await vi.waitFor(() => {
      expect(injections).toEqual(missedInjections(4))
    })

    complete(tab)
    await recovery.recoverOpenTabs()
    expect(injections).toEqual(missedInjections(4))
  })

  it('leaves sites whose config is disabled alone', async () => {
    const tabs = [
      { id: 5, url: 'https://moviplayer.com/watch/5', hooked: false },
    ]
    const { recovery, injections } = setup(tabs, [
      { enabled: false, patterns: [SITE] },
    ])

    await recovery.recoverOpenTabs()

    expect(injections).toEqual([])
  })
})
