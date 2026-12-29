import { beforeEach, describe, expect, it } from 'vitest'
import { createUpgradeContainer } from '@/tests/createUpgradeContainer'
import { installFakePlatform } from '@/tests/platform/createFakePlatform'
import type { FakeStorageAreasApi } from '@/tests/platform/createFakeStorageAreasApi'
import { readV150Store } from '@/tests/v150Backup'
import { defaultKeymap } from './hotkeys'
import { type ExtensionOptions, extensionOptionsSchema } from './schema'
import { ExtensionOptionsService } from './service'

/**
 * Seeds chrome.storage.sync with the extensionOptions the v1.5.0 build wrote
 * (the e2e backup fixture, version 22) and runs the real upgrade chain to the
 * current version. Asserts every user value survives, the fields added since
 * v22 take their defaults, and the result satisfies the current schema.
 */

let storage: FakeStorageAreasApi

beforeEach(() => {
  storage = installFakePlatform().storage
})

describe('extensionOptions upgrade from the v1.5.0 fixture', () => {
  const fixture = readV150Store<ExtensionOptions>('extensionOptions')
  let service: ExtensionOptionsService
  let upgraded: ExtensionOptions

  beforeEach(async () => {
    await storage.sync.set({ extensionOptions: fixture })
    service = createUpgradeContainer().get(ExtensionOptionsService)
    await service.options.upgrade({})
    upgraded = await service.get()
  })

  it('starts from version 22 and ends at the latest version', async () => {
    expect(fixture.version).toBe(22)
    expect(await service.options.getVersion()).toBe(
      service.options.latestVersion
    )
    expect(service.options.latestVersion).toBe(29)
  })

  it('equals the stored values plus the new defaults and nothing else', () => {
    expect(upgraded).toEqual({
      ...fixture.data,
      playerOptions: {
        ...fixture.data.playerOptions,
        enableFullscreenInteraction: true,
        showOffsetChip: true,
      },
      hotkeys: {
        ...fixture.data.hotkeys,
        openSearchPanel: defaultKeymap.openSearchPanel,
      },
      showFloatingButton: true,
      floatingButton: 'floating',
      autoBookmark: false,
      infoPanel: {},
    })
  })

  it('parses with the current schema without changing any value', () => {
    expect(extensionOptionsSchema.parse(upgraded)).toEqual(upgraded)
  })
})
