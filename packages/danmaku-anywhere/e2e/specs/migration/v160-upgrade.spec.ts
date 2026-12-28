import { createReadStream, createWriteStream } from 'node:fs'
import path from 'node:path'
import { pipeline } from 'node:stream/promises'
import { fileURLToPath } from 'node:url'
import { createGunzip } from 'node:zlib'
import type { BrowserContext, Page } from '@playwright/test'
import { expect, test } from '@playwright/test'
import { LATEST_EXTENSION_OPTIONS_VERSION } from '../../../src/common/options/extensionOptions/version'
import { LATEST_PROVIDER_CONFIG_VERSION } from '../../../src/common/options/providerConfig/version'
import { MigrationLegacyPopup } from '../../pom/legacy/v1.6.0/MigrationLegacyPopup'
import { Popup } from '../../pom/Popup'
import { MIGRATION_EXTENSION_ID } from '../../setup/extensionKey'
import {
  dismissReleaseNotes,
  type OptionsSnapshot,
  readOptionsSnapshot,
  schemaViolations,
} from '../../setup/migrationState'
import {
  migrationErrors,
  upgradeToCurrentBuild,
  withPriorInstall,
} from '../../setup/priorInstall'

/**
 * Restores a backup through v1.6.0's own popup, swaps to the current build and
 * asserts the upgrade from v1.6.0 ran without errors: every options store
 * parses against its current schema, the user's options survive, sources keep
 * their order, a VOD source moves onto the maccms manifest disabled with its
 * URLs reduced to their origin, a VOD source without usable URLs is dropped,
 * and the Sources page shows the moved source switched off.
 */

const BACKUP_GZ = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
  '..',
  'fixtures',
  'migration',
  'backup-v160.json.gz'
)

// Mirrors the checked-in v1.6.0 fixture.
const VOD_ID = '3b9f5c2d-8e41-4a7b-b6c3-0d1e2f3a4b5c'
const BROKEN_VOD_ID = '9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d'

interface StoredProviderConfig {
  id: string
  manifestId: string
  name: string
  enabled: boolean
  configValues: Record<string, unknown>
}

test.setTimeout(120_000)

test('upgrading from v1.6.0 keeps the options and moves VOD sources onto the maccms manifest', async () => {
  await withPriorInstall(
    test.info(),
    'v1.6.0',
    async ({ context, consoleWatcher, currentExt, tmpRoot }) => {
      const backupPath = path.join(tmpRoot, 'backup.json')
      await pipeline(
        createReadStream(BACKUP_GZ),
        createGunzip(),
        createWriteStream(backupPath)
      )

      const legacyPopup = await MigrationLegacyPopup.open(
        context,
        MIGRATION_EXTENSION_ID
      )
      await legacyPopup.restoreBackup(backupPath)
      await legacyPopup.close()
      const seededProbe = await openPopup(context)
      const seeded = await readOptionsSnapshot(seededProbe)
      await seededProbe.close()
      expect(seeded.providerConfig?.version, 'seeded at v1.6.0').toBe(6)
      expect(
        seeded.danmakuOptions?.data,
        'seeded danmaku options'
      ).toMatchObject({ offset: -2500, speed: 1.25 })

      await upgradeToCurrentBuild(context, currentExt)

      const probe = await openPopup(context)
      const upgraded = await readOptionsSnapshot(probe)
      const violations = await schemaViolations(probe, upgraded)
      await probe.close()

      expect(migrationErrors(consoleWatcher), 'console errors').toEqual([])
      expect(
        violations,
        'every options store parses against its current schema'
      ).toEqual({})
      assertExtensionOptions(seeded, upgraded)
      expect(upgraded.danmakuOptions, 'danmakuOptions unchanged').toEqual(
        seeded.danmakuOptions
      )
      expect(upgraded.aiProviderConfig, 'aiProviderConfig unchanged').toEqual(
        seeded.aiProviderConfig
      )
      assertProviderConfig(seeded, upgraded)
      await assertSourcesPage(context)
    }
  )
})

function assertExtensionOptions(
  seeded: OptionsSnapshot,
  upgraded: OptionsSnapshot
): void {
  const stored = seeded.extensionOptions?.data as Record<string, unknown>
  const { showFloatingButton, ...before } = stored
  expect(showFloatingButton, 'the fixture turned the button off').toBe(false)
  const after = upgraded.extensionOptions?.data as Record<string, unknown>
  expect(upgraded.extensionOptions?.version).toBe(
    LATEST_EXTENSION_OPTIONS_VERSION
  )
  expect(after, 'extensionOptions kept what the user set in v1.6.0').toEqual({
    ...before,
    floatingButton: 'off',
    showReleaseNotes: after.showReleaseNotes,
    playerOptions: {
      ...(before.playerOptions as Record<string, unknown>),
      showOffsetChip: true,
    },
  })
}

function assertProviderConfig(
  seeded: OptionsSnapshot,
  upgraded: OptionsSnapshot
): void {
  const before = seeded.providerConfig?.data as StoredProviderConfig[]
  const after = upgraded.providerConfig?.data as StoredProviderConfig[]
  expect(upgraded.providerConfig?.version).toBe(LATEST_PROVIDER_CONFIG_VERSION)
  expect(
    after.map((config) => config.id),
    'sources keep their order, the VOD source without URLs is dropped'
  ).toEqual(
    before.map((config) => config.id).filter((id) => id !== BROKEN_VOD_ID)
  )
  expect(
    after.find((config) => config.id === VOD_ID),
    'the VOD source moved onto the maccms manifest, disabled'
  ).toEqual({
    ...before.find((config) => config.id === VOD_ID),
    manifestId: 'maccms',
    enabled: false,
    configValues: {
      baseUrl: 'https://vod.selfhosted.example',
      danmakuApiUrl: 'https://danmu.selfhosted.example',
      stripColor: true,
    },
  })
  for (const config of after.filter((c) => c.id !== VOD_ID)) {
    expect(config, `${config.id} unchanged`).toEqual(
      before.find((c) => c.id === config.id)
    )
  }
}

async function assertSourcesPage(context: BrowserContext): Promise<void> {
  const page = await context.newPage()
  const popup = await Popup.open(page, MIGRATION_EXTENSION_ID, '/providers')
  await dismissReleaseNotes(page)
  await expect(popup.providers.enabledSwitch('My VOD')).not.toBeChecked()
  await expect(popup.providers.enabledSwitch('Home DanDanPlay')).toBeChecked()
  await expect(page.getByText('Old VOD', { exact: true })).toHaveCount(0)
  await page.close()
}

async function openPopup(context: BrowserContext): Promise<Page> {
  const page = await context.newPage()
  await page.goto(
    `chrome-extension://${MIGRATION_EXTENSION_ID}/pages/popup.html`,
    { waitUntil: 'domcontentloaded' }
  )
  await expect(page.locator('#root')).toBeVisible()
  return page
}
