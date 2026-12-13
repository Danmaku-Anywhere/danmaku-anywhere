import { createWriteStream } from 'node:fs'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { pipeline } from 'node:stream/promises'
import { fileURLToPath } from 'node:url'
import { createGzip } from 'node:zlib'
import { expect, test } from '@playwright/test'
import { MigrationLegacyPopup } from '../pom/legacy/v1.6.0/MigrationLegacyPopup'
import { MIGRATION_EXTENSION_ID } from '../setup/extensionKey'
import { ensurePriorRelease } from '../setup/priorRelease'
import { launchExtension } from '../setup/swapExtension'

/**
 * Writes e2e/fixtures/migration/backup-v160.json.gz from v1.6.0 itself.
 * Starts from v1.6.0's own fresh-install export, layers a user's edits on top
 * (reordered sources, a disabled built-in, a self-hosted DanDanPlay server and
 * two VOD sources), restores that through v1.6.0's backup page, and saves
 * v1.6.0's second export as the fixture.
 *
 *   pnpm exec playwright test --config e2e/fixture-gen/playwright.config.ts v160Backup
 */

const OUT_PATH = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
  'fixtures',
  'migration',
  'backup-v160.json.gz'
)

interface ServiceBackup {
  version: number
  data: unknown
}

interface Backup {
  meta: Record<string, unknown>
  services: Record<string, ServiceBackup>
}

test('regenerate the v1.6.0 backup fixture', async () => {
  const tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'da-gen-'))
  const priorExt = await ensurePriorRelease('v1.6.0')
  const context = await launchExtension(path.join(tmpRoot, 'profile'), priorExt)
  try {
    await context.route(
      /api\.github\.com\/repos\/[^/]+\/[^/]+\/releases\//,
      (route) => {
        return route.fulfill({
          json: {
            name: '',
            body: '',
            html_url: 'https://release.invalid',
            published_at: '2020-01-01T00:00:00Z',
          },
        })
      }
    )
    await context.route('**/auth/get-session*', (route) => {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: 'null',
      })
    })
    const popup = await MigrationLegacyPopup.open(
      context,
      MIGRATION_EXTENSION_ID
    )
    const fresh = (await popup.exportBackup()) as Backup
    const seededPath = path.join(tmpRoot, 'seeded.json')
    await fs.writeFile(seededPath, JSON.stringify(withUserEdits(fresh)))
    await popup.restoreBackup(seededPath)

    const exported = (await popup.exportBackup()) as Backup
    await popup.close()

    expect(Object.keys(exported.services).sort()).toEqual(
      Object.keys(fresh.services).sort()
    )
    for (const [name, service] of Object.entries(exported.services)) {
      expect(service.version, `${name} stays at v1.6.0's version`).toBe(
        fresh.services[name]?.version
      )
    }
    expect(
      (exported.services.providerConfig.data as { id: string }[]).map(
        (config) => config.id
      ),
      'v1.6.0 kept every seeded source'
    ).toEqual(
      (
        withUserEdits(fresh).services.providerConfig.data as { id: string }[]
      ).map((config) => config.id)
    )

    await pipeline(
      async function* () {
        yield Buffer.from(JSON.stringify(exported, null, 2), 'utf8')
      },
      createGzip(),
      createWriteStream(OUT_PATH)
    )
  } finally {
    await context.close().catch(() => undefined)
    await fs.rm(tmpRoot, { recursive: true, force: true })
  }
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
