import type { ManifestRunner } from '@danmaku-anywhere/dango'
import { describe, expect, it, vi } from 'vitest'
import { backgroundContainerModule } from '@/background/ioc'
import { LoggerSymbol } from '@/common/Logger'
import { createTestContainer } from '@/tests/createTestContainer'
import { silentLogger } from '@/tests/silentLogger'
import { ManifestRegistry } from './ManifestRegistry'
import { DanmakuProviderFactory } from './ProviderFactory'

describe('ProviderFactory', () => {
  it('runs the config manifest and stamps results with the config id', async () => {
    const runner = {
      runSearch: vi.fn(async () => [
        { providerIds: {}, indexedId: '1', title: 'Frieren', type: 'tv' },
      ]),
      configDefaults: () => ({}),
    }
    const getRunner = vi.fn<ManifestRegistry['getRunner']>(
      async () => runner as unknown as ManifestRunner // lint-specs-allow-cast: ManifestRunner (from @danmaku-anywhere/dango) has private fields; double only implements the methods this suite exercises
    )
    const factory = createTestContainer(
      [backgroundContainerModule],
      [
        { identifier: ManifestRegistry, value: { getRunner } },
        { identifier: LoggerSymbol, value: silentLogger },
      ]
    ).get(DanmakuProviderFactory)

    const service = factory.create({
      id: 'custom-1',
      manifestId: 'dandanplay',
      name: 'Custom DDP',
      enabled: true,
      configValues: { baseUrl: 'https://my-ddp.example' },
    })
    const [season] = await service.search({ keyword: 'frieren' })

    expect(getRunner).toHaveBeenCalledWith('dandanplay')
    expect(season).toMatchObject({
      manifestId: 'dandanplay',
      providerConfigId: 'custom-1',
    })
    expect(runner.runSearch).toHaveBeenCalledWith(
      { q: 'frieren', baseUrl: 'https://my-ddp.example' },
      expect.anything()
    )
  })
})
