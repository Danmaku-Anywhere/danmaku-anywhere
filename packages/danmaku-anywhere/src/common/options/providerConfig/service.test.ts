import { fakeBrowser } from '@webext-core/fake-browser'
import { describe, expect, it } from 'vitest'
import { OptionsUpgradeService } from '@/common/options/upgrade/OptionsUpgradeService'
import { createUpgradeContainer } from '@/tests/createUpgradeContainer'
import { ProviderConfigService } from './service'
import { LATEST_PROVIDER_CONFIG_VERSION } from './version'

describe('ProviderConfigService reset', () => {
  it('empties the list and clears the seeded flag so the built-in sources are seeded again', async () => {
    await fakeBrowser.storage.sync.set({
      providerConfig: { version: 1, data: { notAList: true } },
      providerConfigSeeded: true,
    })
    const container = createUpgradeContainer()
    const upgrader = container.get(OptionsUpgradeService)
    const service = container.get(ProviderConfigService)

    const copy = await upgrader.saveRecoveryCopy('providerConfig')
    await upgrader.resetStore('providerConfig', copy.id)

    const stored = await fakeBrowser.storage.sync.get('providerConfig')
    expect(stored.providerConfig).toEqual({
      version: LATEST_PROVIDER_CONFIG_VERSION,
      data: [],
    })
    await expect(service.hasSeeded()).resolves.toBe(false)
  })
})
