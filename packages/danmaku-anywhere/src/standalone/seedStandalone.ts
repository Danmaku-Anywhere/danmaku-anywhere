import type { Integration } from '@danmaku-anywhere/integration-policy'
import { container } from '@/background/ioc'
import { DanmakuService } from '@/background/services/persistence/DanmakuService'
import { BUILT_IN_AI_PROVIDER_ID } from '@/common/options/aiProviderConfig/constant'
import { ExtensionOptionsService } from '@/common/options/extensionOptions/service'
import {
  zIntegration,
  zIntegrationPolicy,
} from '@/common/options/integrationPolicyStore/schema'
import { LATEST_INTEGRATION_POLICY_VERSION } from '@/common/options/integrationPolicyStore/version'
import { LATEST_MOUNT_CONFIG_VERSION } from '@/common/options/mountConfig/version'
import { createPreviewComments } from './previewComments'
import {
  PREVIEW_EPISODE_TITLE,
  PREVIEW_INTEGRATION_ID,
  PREVIEW_MOUNT_CONFIG_ID,
} from './previewPage'

const SEEDED_KEY = 'standaloneSeeded'

function previewIntegration(): Integration {
  const empty = { selector: [], regex: [] }
  return {
    version: zIntegration.shape.version.value,
    id: PREVIEW_INTEGRATION_ID,
    name: 'Preview page',
    policy: {
      version: zIntegrationPolicy.shape.version.value,
      title: {
        selector: [{ value: '//*[@data-testid="da-title"]', quick: true }],
        regex: [],
      },
      episode: {
        selector: [{ value: '//*[@data-testid="da-episode"]', quick: true }],
        regex: [],
      },
      season: empty,
      episodeTitle: empty,
      options: {},
    },
  }
}

// Returns true on the first run of this browser profile.
export async function seedStandalone(tabUrl: string): Promise<boolean> {
  const { [SEEDED_KEY]: seeded } = await chrome.storage.local.get(SEEDED_KEY)
  if (seeded) {
    return false
  }

  const origin = new URL(tabUrl).origin
  await chrome.storage.local.set({
    xpathPolicy: {
      data: [previewIntegration()],
      version: LATEST_INTEGRATION_POLICY_VERSION,
    },
  })
  await chrome.storage.sync.set({
    mountConfig: {
      data: [
        {
          id: PREVIEW_MOUNT_CONFIG_ID,
          patterns: [`${origin}/*`],
          mediaQuery: 'video',
          enabled: true,
          name: 'Preview page',
          mode: 'xpath',
          integration: PREVIEW_INTEGRATION_ID,
          ai: { providerId: BUILT_IN_AI_PROVIDER_ID },
        },
      ],
      version: LATEST_MOUNT_CONFIG_VERSION,
    },
  })

  const comments = createPreviewComments()
  await container.get(DanmakuService).addCustom({
    title: PREVIEW_EPISODE_TITLE,
    comments,
    commentCount: comments.length,
    schemaVersion: 4,
  })

  await chrome.storage.local.set({ [SEEDED_KEY]: true })
  return true
}

// Options are written after the install upgrade, which they wait for.
export async function seedStandaloneOptions(): Promise<void> {
  await container.get(ExtensionOptionsService).update({
    matchLocalDanmaku: true,
  })
}
