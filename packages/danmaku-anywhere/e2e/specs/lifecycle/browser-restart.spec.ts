import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import type { BrowserContext } from '@playwright/test'
import { expect, test } from '@playwright/test'
import { mockCatalog } from '../../network/catalog'
import { IntegrationPage } from '../../pom/IntegrationPage'
import { getDaClient } from '../../setup/da-client'
import { workerExtensionPath } from '../../setup/fixtures'
import { seedFixtureIntegration } from '../../setup/integration'
import { launchExtension } from '../../setup/swapExtension'

/**
 * A site set up on one day still gets the floating button on the next. Sets a
 * site up, closes the browser, relaunches it with the same profile and opens
 * the site straight away, before Chrome has loaded the extension's registered
 * content scripts. Asserts the floating button shows on that first page.
 */

const ORIGIN = 'https://da-test.invalid'
const MOUNT_PATTERN = `${ORIGIN}/*`

async function launch(userDataDir: string): Promise<BrowserContext> {
  const context = await launchExtension(
    userDataDir,
    await workerExtensionPath()
  )
  const catalog = mockCatalog()
  await context.route(catalog.pattern, catalog.respond)
  return context
}

let tmpRoot: string | undefined

test.afterEach(async () => {
  if (tmpRoot) {
    await fs.rm(tmpRoot, { recursive: true, force: true })
  }
  tmpRoot = undefined
})

test('the first page after a browser restart gets the floating button', async () => {
  tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'da-restart-'))
  const userDataDir = path.join(tmpRoot, 'profile')

  const firstDay = await launch(userDataDir)
  try {
    await seedFixtureIntegration(firstDay, await getDaClient(firstDay), [
      MOUNT_PATTERN,
    ])
    const page = await firstDay.newPage()
    const integrationPage = new IntegrationPage(page)
    await integrationPage.open(`${ORIGIN}/watch/1`, 'native-video.html')
    await expect(integrationPage.floatingButton()).toBeVisible({
      timeout: 10_000,
    })
  } finally {
    await firstDay.close()
  }

  const nextDay = await launch(userDataDir)
  try {
    const page = await nextDay.newPage()
    const integrationPage = new IntegrationPage(page)
    await integrationPage.open(`${ORIGIN}/watch/2`, 'native-video.html')
    await expect(integrationPage.floatingButton()).toBeVisible({
      timeout: 10_000,
    })
  } finally {
    await nextDay.close()
  }
})
