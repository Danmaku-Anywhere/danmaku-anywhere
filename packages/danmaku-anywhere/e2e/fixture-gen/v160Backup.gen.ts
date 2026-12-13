import { test } from '@playwright/test'
import { MigrationLegacyPopup } from '../pom/legacy/v1.6.0/MigrationLegacyPopup'
import { type Backup, regenerateBackupFixture } from './regenerateBackupFixture'

/**
 * Writes e2e/fixtures/migration/backup-v160.json.gz from v1.6.0 itself, with a
 * user's edits on top: reordered sources, a disabled built-in, a self-hosted
 * DanDanPlay server and two VOD sources.
 *
 *   pnpm exec playwright test --config e2e/fixture-gen/playwright.config.ts v160Backup
 */

test('regenerate the v1.6.0 backup fixture', async () => {
  await regenerateBackupFixture({
    tag: 'v1.6.0',
    fileName: 'backup-v160.json.gz',
    open: MigrationLegacyPopup.open,
    withUserEdits,
  })
})

function withUserEdits(fresh: Backup): Backup {
  const services = structuredClone(fresh.services)
  const extensionOptions = services.extensionOptions.data as Record<
    string,
    unknown
  >
  const hotkeys = extensionOptions.hotkeys as Record<
    string,
    { key: string; enabled: boolean }
  >
  services.extensionOptions.data = {
    ...extensionOptions,
    id: '00000000-0000-0000-0000-000000000016',
    lang: 'en',
    searchUsingSimplified: true,
    showFloatingButton: false,
    theme: { colorMode: 'dark' },
    retentionPolicy: { enabled: true, deleteCommentsAfter: 7 },
    playerOptions: {
      ...(extensionOptions.playerOptions as Record<string, unknown>),
      showSkipButton: false,
      showDanmakuTimeline: false,
    },
    hotkeys: {
      ...hotkeys,
      openSearchPanel: { key: 'alt+s', enabled: true },
      unmountComments: { ...hotkeys.unmountComments, enabled: false },
    },
  }

  const danmakuOptions = services.danmakuOptions.data as Record<string, unknown>
  services.danmakuOptions.data = {
    ...danmakuOptions,
    offset: -2500,
    speed: 1.25,
    maxOnScreen: 200,
    filters: [{ type: 'text', value: '剧透', enabled: true }],
    area: { xStart: 0, xEnd: 100, yStart: 10, yEnd: 50 },
    style: {
      ...(danmakuOptions.style as Record<string, unknown>),
      fontSize: 28,
    },
  }

  const builtins = new Map(
    (services.providerConfig.data as { id: string }[]).map((config) => [
      config.id,
      config,
    ])
  )
  services.providerConfig.data = [
    {
      id: '5f0c1a8e-6f15-4d0e-9a7a-1d2c3b4a5f60',
      manifestId: 'dandanplay',
      name: 'Home DanDanPlay',
      enabled: true,
      configValues: {
        baseUrl: 'https://ddp.selfhosted.example',
        chConvert: 0,
      },
    },
    {
      ...builtins.get('tencent'),
      enabled: false,
    },
    {
      id: '3b9f5c2d-8e41-4a7b-b6c3-0d1e2f3a4b5c',
      manifestId: 'legacy:maccms',
      name: 'My VOD',
      enabled: true,
      configValues: {
        danmakuBaseUrl: 'https://vod.selfhosted.example/api.php/provide/vod/',
        danmuicuBaseUrl: 'https://danmu.selfhosted.example/api/danmaku',
        stripColor: true,
      },
    },
    builtins.get('dandanplay'),
    {
      id: '9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d',
      manifestId: 'legacy:maccms',
      name: 'Old VOD',
      enabled: true,
      configValues: {
        danmakuBaseUrl: 'not a url',
        danmuicuBaseUrl: '',
        stripColor: false,
      },
    },
  ]

  services.aiProviderConfig.data = [
    ...(services.aiProviderConfig.data as unknown[]),
    {
      enabled: true,
      id: 'c4d5e6f7-0a1b-4c2d-9e3f-405162738495',
      isBuiltIn: false,
      name: 'local llm',
      provider: 'openai-compatible',
      settings: {
        apiKey: '',
        baseUrl: 'http://localhost:11434/v1',
        headers: {},
        model: 'qwen3:8b',
        providerOptions: {},
        queryParams: {},
      },
    },
  ]

  return { meta: fresh.meta, services }
}
