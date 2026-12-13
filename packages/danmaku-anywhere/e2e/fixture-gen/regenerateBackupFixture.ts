import { createWriteStream } from 'node:fs'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { pipeline } from 'node:stream/promises'
import { fileURLToPath } from 'node:url'
import { createGzip } from 'node:zlib'
import { type BrowserContext, expect } from '@playwright/test'
import { MIGRATION_EXTENSION_ID } from '../setup/extensionKey'
import { ensurePriorRelease } from '../setup/priorRelease'
import { launchExtension } from '../setup/swapExtension'

const FIXTURES_DIR = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
  'fixtures',
  'migration'
)

interface ServiceBackup {
  version: number
  data: unknown
}

export interface Backup {
  meta: Record<string, unknown>
  services: Record<string, ServiceBackup>
}

interface LegacyPopup {
  exportBackup(): Promise<unknown>
  restoreBackup(jsonPath: string): Promise<void>
  close(): Promise<void>
}

interface RegenerateOptions<P extends LegacyPopup> {
  tag: string
  fileName: string
  open: (context: BrowserContext, extensionId: string) => Promise<P>
  withUserEdits: (fresh: Backup) => Backup
  afterRestore?: (popup: P) => Promise<void>
}

// Starts from the release's own fresh-install export, so every store carries
// the version and default fields that release writes, restores the user's
// edits through its backup page, and saves its second export.
export async function regenerateBackupFixture<P extends LegacyPopup>({
  tag,
  fileName,
  open,
  withUserEdits,
  afterRestore,
}: RegenerateOptions<P>): Promise<void> {
  const tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'da-gen-'))
  const priorExt = await ensurePriorRelease(tag)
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
    const popup = await open(context, MIGRATION_EXTENSION_ID)
    const fresh = (await popup.exportBackup()) as Backup
    const seededPath = path.join(tmpRoot, 'seeded.json')
    await fs.writeFile(seededPath, JSON.stringify(withUserEdits(fresh)))
    await popup.restoreBackup(seededPath)
    await afterRestore?.(popup)

    const exported = (await popup.exportBackup()) as Backup
    await popup.close()

    expect(Object.keys(exported.services).sort()).toEqual(
      Object.keys(fresh.services).sort()
    )
    for (const [name, service] of Object.entries(exported.services)) {
      expect(service.version, `${name} stays at ${tag}'s version`).toBe(
        fresh.services[name]?.version
      )
    }

    await pipeline(
      async function* () {
        yield Buffer.from(JSON.stringify(exported, null, 2), 'utf8')
      },
      createGzip(),
      createWriteStream(path.join(FIXTURES_DIR, fileName))
    )
  } finally {
    await context.close().catch(() => undefined)
    await fs.rm(tmpRoot, { recursive: true, force: true })
  }
}
