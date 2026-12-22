import { describe, expect, it } from 'vitest'
import { LATEST_INTEGRATION_POLICY_VERSION } from '@/common/options/integrationPolicyStore/version'
import { LATEST_MOUNT_CONFIG_VERSION } from '@/common/options/mountConfig/version'
import { installFakePlatform } from '@/tests/platform/createFakePlatform'
import { PREVIEW_INTEGRATION_ID, PREVIEW_MOUNT_CONFIG_ID } from './previewPage'
import { markSeeded, seedStandalone, seedState } from './seedStandalone'

/**
 * The preview seeds a mount config and an integration for its own origin. A
 * storage seeded by the old preview reads as outdated, and seeding it swaps
 * the old entries for the new ones while keeping what a reviewer added; once
 * marked, the next start reads as current.
 */

const tabUrl = 'https://preview.test/watch/freelancer/1/1'

function idsOf(list: unknown) {
  return (list as { data: { id: string }[] }).data.map(({ id }) => id)
}

describe('seedStandalone', () => {
  it('seeds an empty storage once and then reads as current', async () => {
    const fake = installFakePlatform()

    expect(await seedState()).toBe('none')
    await seedStandalone(tabUrl)
    await markSeeded()

    const { mountConfig } = await fake.storage.sync.get('mountConfig')
    const { xpathPolicy } = await fake.storage.local.get('xpathPolicy')
    expect(idsOf(mountConfig)).toEqual([PREVIEW_MOUNT_CONFIG_ID])
    expect(idsOf(xpathPolicy)).toEqual([PREVIEW_INTEGRATION_ID])
    expect(await seedState()).toBe('current')
  })

  it('replaces the old preview entries and keeps a reviewer entry', async () => {
    const fake = installFakePlatform()
    await fake.storage.local.set({
      standaloneSeeded: true,
      xpathPolicy: {
        version: LATEST_INTEGRATION_POLICY_VERSION,
        data: [{ id: 'standalone-preview-integration' }, { id: 'mine' }],
      },
    })
    await fake.storage.sync.set({
      mountConfig: {
        version: LATEST_MOUNT_CONFIG_VERSION,
        data: [{ id: 'standalone-preview-mount' }, { id: 'mine' }],
      },
    })

    expect(await seedState()).toBe('outdated')
    await seedStandalone(tabUrl)
    await markSeeded()

    const { mountConfig } = await fake.storage.sync.get('mountConfig')
    const { xpathPolicy } = await fake.storage.local.get('xpathPolicy')
    expect(idsOf(mountConfig)).toEqual(['mine', PREVIEW_MOUNT_CONFIG_ID])
    expect(idsOf(xpathPolicy)).toEqual(['mine', PREVIEW_INTEGRATION_ID])
    expect(await fake.storage.local.get('standaloneSeeded')).toEqual({})
    expect(await seedState()).toBe('current')
  })
})
