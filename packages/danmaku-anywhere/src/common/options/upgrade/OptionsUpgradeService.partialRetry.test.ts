import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createUpgradeContainer } from '@/tests/createUpgradeContainer'
import { installFakePlatform } from '@/tests/platform/createFakePlatform'
import type { FakeStorageAreasApi } from '@/tests/platform/createFakeStorageAreasApi'
import { OptionsUpgradeService } from './OptionsUpgradeService'

/**
 * The mountConfig v5 step reads the integration policy store to tell AI mounts
 * from XPath ones, and the policy upgrade drops useAI. When mountConfig fails,
 * the upgrade stops before the policy store, so the retry still sees useAI
 * and the AI mount stays an AI mount instead of turning into an XPath one.
 */

let storage: FakeStorageAreasApi

beforeEach(() => {
  storage = installFakePlatform().storage
})

const aiPolicy = {
  id: 'policy-ai',
  name: 'AI policy',
  policy: {
    title: { selector: [], regex: [] },
    episode: { selector: [], regex: [] },
    season: { selector: [], regex: [] },
    episodeTitle: { selector: [], regex: [] },
    options: {
      titleOnly: false,
      dandanplay: { useMatchApi: false },
      useAI: true,
    },
  },
}

const aiMount = {
  name: 'AI site',
  patterns: ['https://ai.example.com/*'],
  mediaQuery: 'video',
  enabled: true,
  integration: 'policy-ai',
}

async function readStored(area: 'sync' | 'local', key: string) {
  const stored = await storage[area].get(key)
  return stored[key] as { version: number; data: unknown } | undefined
}

describe('retrying a partial options upgrade', () => {
  it('keeps an AI mount when mountConfig fails on the first attempt', async () => {
    await storage.local.set({
      xpathPolicy: { data: [aiPolicy], version: 3 },
    })
    await storage.sync.set({
      mountConfig: { data: [aiMount], version: 4 },
    })
    const set = storage.sync.set.bind(storage.sync)
    const failing = vi
      .spyOn(storage.sync, 'set')
      .mockImplementation(async (items) => {
        if ('mountConfig' in items) {
          throw new Error('QUOTA_BYTES quota exceeded')
        }
        return set(items)
      })

    await expect(
      createUpgradeContainer({ ready: false })
        .get(OptionsUpgradeService)
        .upgrade()
    ).rejects.toThrow(/mountConfig/)
    expect(await readStored('local', 'xpathPolicy')).toMatchObject({
      version: 3,
    })
    failing.mockRestore()

    await createUpgradeContainer({ ready: false })
      .get(OptionsUpgradeService)
      .upgrade()

    const mounts = await readStored('sync', 'mountConfig')
    expect(mounts?.data).toEqual([
      expect.objectContaining({ name: 'AI site', mode: 'ai' }),
    ])
  })
})
