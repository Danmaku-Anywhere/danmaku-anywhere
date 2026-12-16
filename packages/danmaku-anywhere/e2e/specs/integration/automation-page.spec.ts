import type { Page } from '@playwright/test'
import { LATEST_INTEGRATION_POLICY_VERSION } from '../../../src/common/options/integrationPolicyStore/version'
import { IntegrationPage } from '../../pom/IntegrationPage'
import { SearchPage } from '../../pom/SearchPage'
import { Toast } from '../../pom/Toast'
import { expect, test } from '../../setup/fixtures'
import { uiText, uiTextPart } from '../../setup/i18n'
import {
  buildFixtureIntegrationPolicy,
  seedFixtureIntegration,
  seedXPathIntegration,
} from '../../setup/integration'
import { applyProfile } from '../../setup/profile'

/**
 * The Automation tab leads with one status line for the site and the episode
 * on the page, with the action that gets comments going, and keeps the run
 * trace visible below it. Covers a site with no rules yet, a paused tab that
 * still shows its last run and resumes, and a show no source has, whose status
 * offers a search prefilled with the title.
 */

const ORIGIN = 'https://da-test.invalid'
const NATIVE_URL = `${ORIGIN}/native/`
const MOUNT_PATTERN = `${ORIGIN}/*`
const DDP_SEARCH_URL = /\/ddp\/api\/v2\/search\/anime/

async function openAutomationTab(page: Page, integrationPage: IntegrationPage) {
  await expect(integrationPage.floatingButton()).toBeVisible()
  await page.keyboard.press('Alt+K')
  const window = integrationPage.controllerWindow()
  await expect(window).toBeVisible()
  await window.getByRole('tab', { name: uiText('tabs.integration') }).click()
  return window
}

test('a site with no rules offers to set them up instead of a trace', async ({
  page,
  da,
}) => {
  await seedXPathIntegration(da, {
    patterns: [MOUNT_PATTERN],
    policy: buildFixtureIntegrationPolicy(),
  })
  await da.storage.setRaw('local', 'xpathPolicy', {
    data: [],
    version: LATEST_INTEGRATION_POLICY_VERSION,
  })
  await da.mount.waitForRegistration(MOUNT_PATTERN, 5_000)

  const integrationPage = new IntegrationPage(page)
  await page.bringToFront()
  await integrationPage.open(NATIVE_URL, 'native-video.html')
  const window = await openAutomationTab(page, integrationPage)

  const status = window.getByTestId('automation-status')
  await expect(status).toContainText(uiTextPart('integration.status.notSetUp'))
  await expect(window.getByTestId('matching-trace')).toBeHidden()

  await status
    .getByRole('button', { name: uiText('integration.status.setUp') })
    .click()
  await expect(status).toBeHidden()
})

test('a paused tab keeps its last run on screen and resumes', async ({
  context,
  page,
  da,
}) => {
  await seedFixtureIntegration(context, da, [MOUNT_PATTERN])

  const integrationPage = new IntegrationPage(page)
  await page.bringToFront()
  await integrationPage.open(NATIVE_URL, 'native-video.html')
  await da.mount.waitForMount(undefined, 15_000)
  const window = await openAutomationTab(page, integrationPage)

  const status = window.getByTestId('automation-status')
  await expect(status).toHaveAttribute('data-status', 'showing')

  await window
    .getByRole('switch', { name: uiText('integration.autoMode') })
    .click()

  await expect(status).toContainText(uiTextPart('integration.status.paused'))
  await expect(window.getByTestId('trace-stage-mount')).toContainText(
    uiTextPart('integration.trace.reason.mounted')
  )

  await status
    .getByRole('button', { name: uiText('integration.status.resume') })
    .click()
  await expect(status).not.toHaveAttribute('data-status', 'paused')
})

test('a show no source has offers a search for its title', async ({
  context,
  page,
  da,
}) => {
  await applyProfile(context, da, {
    providers: { dandanplay: { enabled: true } },
    network: [
      {
        pattern: DDP_SEARCH_URL,
        respond: (route) => route.fulfill({ json: { animes: [] } }),
      },
    ],
  })
  await seedXPathIntegration(da, {
    patterns: [MOUNT_PATTERN],
    policy: buildFixtureIntegrationPolicy(),
  })
  await da.mount.waitForRegistration(MOUNT_PATTERN, 5_000)

  const integrationPage = new IntegrationPage(page)
  await page.bringToFront()
  await integrationPage.open(NATIVE_URL, 'native-video.html')
  await new Toast(page).expectError(
    uiTextPart('integration.alert.noEpisodeFound', {
      title: 'DA Integration Test',
    }),
    { timeout: 15_000 }
  )
  const window = await openAutomationTab(page, integrationPage)

  const status = window.getByTestId('automation-status')
  await expect(status).toContainText(
    uiTextPart('integration.trace.reason.notFound')
  )
  await status
    .getByRole('button', { name: uiText('integration.status.search') })
    .click()

  await expect(new SearchPage(page).input).toHaveValue('DA Integration Test')
})
