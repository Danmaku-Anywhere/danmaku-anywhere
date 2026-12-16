import type { Integration } from '@danmaku-anywhere/integration-policy'
import { selectors } from '@danmaku-anywhere/mock-site/selectors'
import { BUILT_IN_AI_PROVIDER_ID } from '@/common/options/aiProviderConfig/constant'
import {
  zIntegration,
  zIntegrationPolicy,
} from '@/common/options/integrationPolicyStore/schema'
import { LATEST_INTEGRATION_POLICY_VERSION } from '@/common/options/integrationPolicyStore/version'
import type { MountConfig } from '@/common/options/mountConfig/schema'
import { LATEST_MOUNT_CONFIG_VERSION } from '@/common/options/mountConfig/version'
import { platform } from '@/common/platform/platform'
import { PREVIEW_INTEGRATION_ID, PREVIEW_MOUNT_CONFIG_ID } from './previewPage'

const SEED_VERSION_KEY = 'standaloneSeedVersion'
const LEGACY_SEEDED_KEY = 'standaloneSeeded'
const SEED_VERSION = 2
const LEGACY_IDS = [
  'standalone-preview-integration',
  'standalone-preview-mount',
]

type SeedState = 'current' | 'outdated' | 'none'

interface VersionedList<T> {
  data: T[]
  version: number
}

function previewIntegration(): Integration {
  const empty = { selector: [], regex: [] }
  return {
    version: zIntegration.shape.version.value,
    id: PREVIEW_INTEGRATION_ID,
    name: 'Preview site',
    policy: {
      version: zIntegrationPolicy.shape.version.value,
      title: { selector: [{ value: selectors.title, quick: true }], regex: [] },
      season: {
        selector: [{ value: selectors.season, quick: true }],
        regex: [],
      },
      episode: {
        selector: [{ value: selectors.episode, quick: true }],
        regex: [],
      },
      episodeTitle: empty,
      options: {},
    },
  }
}

function previewMountConfig(origin: string): MountConfig {
  return {
    id: PREVIEW_MOUNT_CONFIG_ID,
    patterns: [`${origin}/*`],
    mediaQuery: selectors.video,
    enabled: true,
    name: 'Preview site',
    mode: 'xpath',
    integration: PREVIEW_INTEGRATION_ID,
    ai: { providerId: BUILT_IN_AI_PROVIDER_ID },
  }
}

// Keeps whatever a reviewer added and swaps in the preview's own entry. A
// list stored at another version is replaced, since its shape may differ.
function withPreviewEntry<T extends { id: string }>(
  stored: VersionedList<T> | undefined,
  version: number,
  entry: T
): VersionedList<T> {
  const ownIds = [...LEGACY_IDS, entry.id]
  const kept =
    stored?.version === version
      ? stored.data.filter(({ id }) => !ownIds.includes(id))
      : []
  return { data: [...kept, entry], version }
}

export async function seedState(): Promise<SeedState> {
  const stored = await platform.storage.local.get([
    SEED_VERSION_KEY,
    LEGACY_SEEDED_KEY,
  ])
  if (stored[SEED_VERSION_KEY] === SEED_VERSION) {
    return 'current'
  }
  if (stored[SEED_VERSION_KEY] !== undefined || stored[LEGACY_SEEDED_KEY]) {
    return 'outdated'
  }
  return 'none'
}

export async function seedStandalone(tabUrl: string): Promise<void> {
  const origin = new URL(tabUrl).origin
  const { xpathPolicy } = await platform.storage.local.get('xpathPolicy')
  const { mountConfig } = await platform.storage.sync.get('mountConfig')
  await platform.storage.local.set({
    xpathPolicy: withPreviewEntry(
      xpathPolicy as VersionedList<Integration> | undefined,
      LATEST_INTEGRATION_POLICY_VERSION,
      previewIntegration()
    ),
  })
  await platform.storage.sync.set({
    mountConfig: withPreviewEntry(
      mountConfig as VersionedList<MountConfig> | undefined,
      LATEST_MOUNT_CONFIG_VERSION,
      previewMountConfig(origin)
    ),
  })
}

export async function markSeeded(): Promise<void> {
  await platform.storage.local.set({ [SEED_VERSION_KEY]: SEED_VERSION })
  await platform.storage.local.remove(LEGACY_SEEDED_KEY)
}
