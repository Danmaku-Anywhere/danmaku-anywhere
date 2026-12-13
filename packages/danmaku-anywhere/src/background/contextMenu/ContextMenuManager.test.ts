import { describe, expect, it } from 'vitest'
import { LoggerSymbol } from '@/common/Logger'
import type { MountConfig } from '@/common/options/mountConfig/schema'
import { MountConfigService } from '@/common/options/mountConfig/service'
import { ContextMenusApiSymbol } from '@/common/platform/ContextMenusApi'
import { ExtensionRuntimeApiSymbol } from '@/common/platform/ExtensionRuntimeApi'
import { I18nApiSymbol } from '@/common/platform/I18nApi'
import { TabsApiSymbol } from '@/common/platform/TabsApi'
import { WindowsApiSymbol } from '@/common/platform/WindowsApi'
import { createTestContainer } from '@/tests/createTestContainer'
import { createFakeContextMenusApi } from '@/tests/platform/createFakeContextMenusApi'
import { createFakeExtensionRuntimeApi } from '@/tests/platform/createFakeExtensionRuntimeApi'
import { createFakeTabsApi } from '@/tests/platform/createFakeTabsApi'
import { createFakeWindowsApi } from '@/tests/platform/createFakeWindowsApi'
import { silentLogger } from '@/tests/silentLogger'
import { ContextMenuManager } from './ContextMenuManager'

/**
 * The single "Enable on this site" checkbox decides what to do from the stored
 * configs at click time: it creates a config for an unknown site and flips an
 * existing one, preferring an enabled match.
 */

const URL = 'https://video.example/watch/1'

function config(id: string, enabled: boolean, pattern: string): MountConfig {
  return { id, enabled, patterns: [pattern], name: id } as MountConfig
}

function setup(initial: MountConfig[]) {
  const configs = [...initial]
  const service = {
    getAll: async () => configs,
    createByUrl: async (url: string) => {
      configs.push(
        config('created', true, `${new globalThis.URL(url).origin}/*`)
      )
    },
    update: async (id: string, partial: Partial<MountConfig>) => {
      const index = configs.findIndex((c) => c.id === id)
      configs[index] = { ...configs[index], ...partial }
    },
  }
  const manager = createTestContainer(
    [],
    [
      { identifier: MountConfigService, value: service },
      { identifier: LoggerSymbol, value: silentLogger },
      { identifier: TabsApiSymbol, value: createFakeTabsApi() },
      {
        identifier: ExtensionRuntimeApiSymbol,
        value: createFakeExtensionRuntimeApi(),
      },
      { identifier: WindowsApiSymbol, value: createFakeWindowsApi() },
      { identifier: ContextMenusApiSymbol, value: createFakeContextMenusApi() },
      { identifier: I18nApiSymbol, value: { getMessage: () => '' } },
    ]
  ).get(ContextMenuManager)
  return { manager, configs }
}

describe('ContextMenuManager.toggleSite', () => {
  it('creates an enabled config for a site that has none', async () => {
    const { manager, configs } = setup([])
    await manager.toggleSite(URL)
    expect(configs.map((c) => [c.patterns[0], c.enabled])).toEqual([
      ['https://video.example/*', true],
    ])
  })

  it('disables the enabled match', async () => {
    const { manager, configs } = setup([
      config('off', false, 'https://video.example/*'),
      config('on', true, 'https://video.example/watch/*'),
    ])
    await manager.toggleSite(URL)
    expect(configs.map((c) => [c.id, c.enabled])).toEqual([
      ['off', false],
      ['on', false],
    ])
  })

  it('enables a disabled match', async () => {
    const { manager, configs } = setup([
      config('off', false, 'https://video.example/*'),
    ])
    await manager.toggleSite(URL)
    expect(configs.map((c) => [c.id, c.enabled])).toEqual([['off', true]])
  })
})
