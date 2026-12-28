import type { Page } from '@playwright/test'
import { mockExampleSource } from '../../network/exampleSource'
import { IntegrationPage } from '../../pom/IntegrationPage'
import { Popup } from '../../pom/Popup'
import { ProvidersPage } from '../../pom/ProvidersPage'
import { SearchPage } from '../../pom/SearchPage'
import { getTabId, getWindowCount } from '../../setup/browserTabs'
import type { DaClient } from '../../setup/daClient'
import { expect, test } from '../../setup/fixtures'
import { uiText } from '../../setup/i18n'
import {
  buildFixtureIntegrationPolicy,
  seedXPathIntegration,
} from '../../setup/integration'
import { applyProfile } from '../../setup/profile'

/**
 * The way from Search to the Sources page. With every source disabled, both
 * the popup and the in-page search tab say so as soon as they open and offer a
 * button to the Sources page: in place in the popup, in a window of its own
 * that knows the video tab from the page. Asserts the message, where each
 * button leads, that the search is kept on return, and that enabling a source
 * in the search settings or in the new window clears the in-page message.
 */

const ORIGIN = 'https://da-test.invalid'
const NATIVE_URL = `${ORIGIN}/native/`
const MOUNT_PATTERN = `${ORIGIN}/*`

const NO_PROVIDERS = uiText('searchPage.error.noProviders')

test('the popup says no source is enabled and leads to Sources', async ({
  context,
  page,
  extensionId,
  da,
}) => {
  await applyProfile(context, da, { providers: {} })

  const popup = await Popup.open(page, extensionId)
  await expect(
    popup.search.noProvidersNotice.getByText(NO_PROVIDERS)
  ).toBeVisible()

  const pagesBefore = context.pages().length
  await popup.search.noProvidersNotice.getByRole('button').click()
  await expect(page).toHaveURL(/#\/providers$/)
  await expect(popup.providers.installedHeading(2)).toBeVisible()
  expect(context.pages()).toHaveLength(pagesBefore)
})

test('the toolbar button leads to Sources and the search is kept', async ({
  context,
  page,
  extensionId,
  da,
}) => {
  await applyProfile(context, da, {
    providers: { example: { enabled: true } },
    network: [mockExampleSource()],
  })

  const popup = await Popup.open(page, extensionId)
  await expect(popup.search.manageSourcesButtons()).toHaveCount(1)
  await popup.search.input.fill('harbor')
  await popup.search.manageSourcesButtons().click()
  await expect(page).toHaveURL(/#\/providers$/)
  await expect(popup.providers.installedHeading(2)).toBeVisible()

  await page.goBack()
  await expect(popup.search.input).toHaveValue('harbor')
  await expect(popup.search.seasonCard('example')).toBeVisible()
})

async function openInPageSearch(page: Page, da: DaClient): Promise<SearchPage> {
  await seedXPathIntegration(da, {
    patterns: [MOUNT_PATTERN],
    policy: buildFixtureIntegrationPolicy(),
  })
  await da.mount.waitForRegistration(MOUNT_PATTERN, 5_000)

  const integrationPage = new IntegrationPage(page)
  await page.bringToFront()
  await integrationPage.open(NATIVE_URL, 'native-video.html')
  await expect(integrationPage.floatingButton()).toBeVisible({
    timeout: 10_000,
  })
  await integrationPage.openControllerTab(uiText('tabs.search'))
  return new SearchPage(page)
}

test('the in-page search tab opens Sources in its own window', async ({
  context,
  page,
  da,
}) => {
  await applyProfile(context, da, {
    providers: {},
    network: [mockExampleSource()],
  })
  const search = await openInPageSearch(page, da)
  await expect(search.noProvidersNotice.getByText(NO_PROVIDERS)).toBeVisible()

  const videoTabId = await getTabId(context, MOUNT_PATTERN)
  const windowsBefore = await getWindowCount(context)
  const openedPromise = context.waitForEvent('page')
  await search.noProvidersNotice.getByRole('button').click()
  const opened = await openedPromise

  await expect(opened).toHaveURL(
    new RegExp(`\\?detached=1&tabId=${videoTabId}#/providers$`)
  )
  await expect.poll(() => getWindowCount(context)).toBe(windowsBefore + 1)
  const sources = new ProvidersPage(opened)
  await expect(sources.installedHeading(2)).toBeVisible()

  await sources.enabledSwitch('Example Video').click()
  await expect(search.noProvidersNotice).toBeHidden()
  await expect(search.input).toBeVisible()
})

test('a source can be switched back on from the in-page search settings', async ({
  context,
  page,
  da,
}) => {
  await applyProfile(context, da, {
    providers: {},
    network: [mockExampleSource()],
  })
  const search = await openInPageSearch(page, da)
  await expect(search.noProvidersNotice).toBeVisible()

  await search.settingsButton.click()
  await search.settingsSourceSwitch('Example Video').click()

  await expect(search.noProvidersNotice).toBeHidden()
})
