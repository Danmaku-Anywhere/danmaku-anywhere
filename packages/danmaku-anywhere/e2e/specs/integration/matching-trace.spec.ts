import type { Locator, Page } from '@playwright/test'
import { IntegrationPage } from '../../pom/IntegrationPage'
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
 * The Automation tab of the in-page controller shows what automatic matching
 * did for the episode on the page, one row per stage from reading the page to
 * showing comments. Covers a local episode that mounts, where fetching is
 * skipped, and a show no source has, where the run stops at finding the
 * episode. Asserts each row's text and status.
 */

const ORIGIN = 'https://da-test.invalid'
const NATIVE_URL = `${ORIGIN}/native/`
const MOUNT_PATTERN = `${ORIGIN}/*`
const DDP_SEARCH_URL = /\/ddp\/api\/v2\/search\/anime/

async function openAutomationTab(page: Page, integrationPage: IntegrationPage) {
  await page.keyboard.press('Alt+K')
  const window = integrationPage.controllerWindow()
  await expect(window).toBeVisible()
  await window.getByRole('tab', { name: uiText('tabs.integration') }).click()
  return window
}

function stageRow(window: Locator, stage: string) {
  return window.getByTestId(`trace-stage-${stage}`)
}

test('a local episode shows every stage through showing comments', async ({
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

  await expect(stageRow(window, 'capture')).toContainText(
    uiTextPart('integration.trace.reason.nodesFound')
  )
  await expect(stageRow(window, 'parse')).toContainText('DA Integration Test')
  await expect(stageRow(window, 'parse')).toContainText(
    uiTextPart('integration.trace.parser.rules')
  )
  await expect(stageRow(window, 'match')).toContainText(
    uiTextPart('anime.matchingStrategy.local')
  )
  await expect(stageRow(window, 'fetch')).toContainText(
    uiTextPart('integration.trace.reason.localEpisode')
  )
  await expect(stageRow(window, 'mount')).toContainText(
    uiTextPart('integration.trace.reason.mounted')
  )
  await expect(stageRow(window, 'mount')).toHaveAttribute('data-status', 'ok')
})

test('a show no source has stops at finding the episode', async ({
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

  await expect(stageRow(window, 'parse')).toContainText('DA Integration Test')
  await expect(stageRow(window, 'parse')).toContainText(
    uiTextPart('integration.trace.parser.rules')
  )
  await expect(stageRow(window, 'match')).toContainText(
    uiTextPart('integration.trace.reason.notFound')
  )
  await expect(stageRow(window, 'match')).toHaveAttribute(
    'data-status',
    'failed'
  )
  await expect(stageRow(window, 'fetch')).toHaveAttribute(
    'data-status',
    'pending'
  )
  await expect(stageRow(window, 'mount')).toHaveAttribute(
    'data-status',
    'pending'
  )
})
