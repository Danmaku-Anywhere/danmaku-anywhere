import { Container } from 'inversify'
import { describe, expect, it, vi } from 'vitest'
import { LoggerSymbol } from '@/common/Logger'
import type { MountConfig } from '@/common/options/mountConfig/schema'
import { MountConfigService } from '@/common/options/mountConfig/service'
import { TabsApiSymbol } from '@/common/platform/TabsApi'
import { matchUrl } from '@/common/utils/matchUrl'
import { createFakeTab } from '@/tests/platform/createFakeTab'
import { createFakeTabsApi } from '@/tests/platform/createFakeTabsApi'
import { silentLogger } from '@/tests/silentLogger'
import { MountConfigTabReloader } from './MountConfigTabReloader'

/**
 * Open tabs are reloaded when a mount config change makes them start or stop
 * matching an enabled pattern, so the content script comes or goes without a
 * manual refresh. Runs against a fake set of open tabs and asserts which tab
 * ids get reloaded for each change.
 */

type ConfigListener = (configs: MountConfig[] | undefined) => Promise<void>
type ConfigInput = Pick<MountConfig, 'enabled' | 'patterns'>

const TABS = [
  createFakeTab({ id: 1, url: 'https://video.example/watch/1' }),
  createFakeTab({ id: 2, url: 'https://other.example/play' }),
  createFakeTab({ id: 3, url: 'https://unrelated.example/' }),
]

function toMountConfigs(configs: ConfigInput[]): MountConfig[] {
  return configs.map((config, i) => {
    return { ...config, id: `config-${i}`, name: `config-${i}` } as MountConfig
  })
}

async function setup(stored: ConfigInput[]) {
  let onChange: ConfigListener | undefined
  const mountConfigService = {
    getAll: async () => {
      return toMountConfigs(stored)
    },
    options: {
      onChange: (listener: ConfigListener) => {
        onChange = listener
      },
    },
  }

  const tabs = createFakeTabsApi([...TABS])
  tabs.query = async ({ url }) => {
    return TABS.filter((tab) => {
      return typeof url === 'string' && matchUrl(tab.url ?? '', url)
    })
  }
  const reloaded = tabs.reloaded

  const container = new Container({ autobind: true })
  container.bind(LoggerSymbol).toConstantValue(silentLogger)
  container.bind(TabsApiSymbol).toConstantValue(tabs)
  container
    .bind<unknown>(MountConfigService)
    .toConstantValue(mountConfigService)
  container.get(MountConfigTabReloader).setup()
  await vi.waitFor(async () => {
    await onChange?.(toMountConfigs(stored))
    expect(reloaded).toEqual([])
  })

  async function changeConfigs(configs: ConfigInput[]) {
    await onChange?.(toMountConfigs(configs))
  }

  return { reloaded, changeConfigs }
}

const video = { enabled: true, patterns: ['https://video.example/*'] }
const videoWatch = {
  enabled: true,
  patterns: ['https://video.example/watch/*'],
}
const other = { enabled: true, patterns: ['https://other.example/*'] }

describe('MountConfigTabReloader', () => {
  it('reloads tabs that match a newly enabled config', async () => {
    const { reloaded, changeConfigs } = await setup([
      { ...video, enabled: false },
    ])

    await changeConfigs([video])

    expect(reloaded).toEqual([1])
  })

  it('reloads tabs that no longer match any enabled config', async () => {
    const { reloaded, changeConfigs } = await setup([video, other])

    await changeConfigs([{ ...video, enabled: false }, other])

    expect(reloaded).toEqual([1])
  })

  it('reloads tabs whose config is deleted', async () => {
    const { reloaded, changeConfigs } = await setup([video, other])

    await changeConfigs([other])

    expect(reloaded).toEqual([1])
  })

  it('leaves a tab alone when another enabled config still matches it', async () => {
    const { reloaded, changeConfigs } = await setup([video, videoWatch])

    await changeConfigs([{ ...video, enabled: false }, videoWatch])

    expect(reloaded).toEqual([])
  })

  it('reloads each tab once when one pattern is swapped for another', async () => {
    const { reloaded, changeConfigs } = await setup([videoWatch])

    await changeConfigs([video])

    expect(reloaded).toEqual([1])
  })

  it('does nothing when the enabled patterns do not change', async () => {
    const { reloaded, changeConfigs } = await setup([video, other])

    await changeConfigs([other, video])

    expect(reloaded).toEqual([])
  })
})
