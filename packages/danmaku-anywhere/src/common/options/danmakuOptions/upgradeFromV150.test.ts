import { beforeEach, describe, expect, it } from 'vitest'
import { createUpgradeContainer } from '@/tests/createUpgradeContainer'
import { installFakePlatform } from '@/tests/platform/createFakePlatform'
import type { FakeStorageAreasApi } from '@/tests/platform/createFakeStorageAreasApi'
import { readV150Store } from '@/tests/v150Backup'
import { type DanmakuOptions, defaultDanmakuOptions } from './constant'
import { danmakuOptionsSchema } from './schema'
import { DanmakuOptionsService } from './service'

/**
 * Seeds chrome.storage.sync with the danmakuOptions the v1.5.0 build wrote
 * (the e2e backup fixture, version 7) and runs the real upgrade chain to the
 * current version. Asserts the user's style, filters and layout survive, the
 * short-lived dedup field is gone, and the new fields take their defaults.
 */

let storage: FakeStorageAreasApi

beforeEach(() => {
  storage = installFakePlatform().storage
})

describe('danmakuOptions upgrade from the v1.5.0 fixture', () => {
  const fixture = readV150Store<DanmakuOptions>('danmakuOptions')
  let service: DanmakuOptionsService
  let upgraded: DanmakuOptions

  beforeEach(async () => {
    await storage.sync.set({ danmakuOptions: fixture })
    service = createUpgradeContainer().get(DanmakuOptionsService)
    await service.options.upgrade({})
    upgraded = await service.get()
  })

  it('starts from version 7 and ends at the latest version', async () => {
    expect(fixture.version).toBe(7)
    expect(await service.options.getVersion()).toBe(
      service.options.latestVersion
    )
    expect(service.options.latestVersion).toBe(10)
  })

  it('equals the stored values plus the new defaults and nothing else', () => {
    expect(upgraded).toEqual({
      ...fixture.data,
      collapse: defaultDanmakuOptions.collapse,
      occlusion: false,
      occlusionModel: 'people',
      occlusionConfidence: 0.5,
      occlusionEdgeSoftness: 1,
      occlusionQuality: 'medium',
    })
  })

  it('parses with the current schema without changing any value', () => {
    expect(danmakuOptionsSchema.parse(upgraded)).toEqual(upgraded)
  })
})
