import type { BrowserContext } from '@playwright/test'
import { BUILT_IN_AI_PROVIDER_ID } from '../../../src/common/options/aiProviderConfig/constant'
import { LATEST_MOUNT_CONFIG_VERSION } from '../../../src/common/options/mountConfig/version'
import { IntegrationPage } from '../../pom/IntegrationPage'
import { Popup } from '../../pom/Popup'
import type { DaClient } from '../../setup/da-client'
import { expect, test } from '../../setup/fixtures'
import { uiTextPart } from '../../setup/i18n'
import { applyProfile } from '../../setup/profile'

/**
 * The mount availability banner on the popup. Closing the "not enabled on this
 * site" banner keeps it closed when the popup reopens for the same site, and
 * its Enable button sets the site up in one click and connects the page. On an
 * enabled site whose page has not connected yet, a banner that cannot be closed
 * says so and its Reload button reloads the page until it connects. On a page
 * that is connected to a mount config, an empty library tells the user how to
 * get danmaku onto the video.
 */

const ORIGIN = 'https://da-test.invalid'

async function seedManualMountConfig(
  context: BrowserContext,
  da: DaClient
): Promise<void> {
  await applyProfile(context, da, {})
  await da.storage.setRaw('sync', 'mountConfig', {
    data: [
      {
        id: 'e2e-manual',
        patterns: [`${ORIGIN}/*`],
        mediaQuery: 'video',
        enabled: true,
        name: 'da-test',
        mode: 'manual',
        ai: { providerId: BUILT_IN_AI_PROVIDER_ID },
      },
    ],
    version: LATEST_MOUNT_CONFIG_VERSION,
  })
  await da.mount.waitForRegistration(`${ORIGIN}/*`, 5_000)
}

async function getTabId(context: BrowserContext): Promise<number> {
  const [sw] = context.serviceWorkers()
  const worker = sw ?? (await context.waitForEvent('serviceworker'))
  const tabId = await worker.evaluate(async (url) => {
    const [tab] = await chrome.tabs.query({ url })
    return tab?.id
  }, `${ORIGIN}/*`)
  if (tabId === undefined) {
    throw new Error(`No tab matches ${ORIGIN}`)
  }
  return tabId
}

test('a dismissed no-config banner stays closed for that site', async ({
  context,
  page,
  extensionId,
  da,
}) => {
  await applyProfile(context, da, {})
  await new IntegrationPage(page).open(`${ORIGIN}/watch/`, 'native-video.html')
  const tabId = await getTabId(context)

  const popupPage = await context.newPage()
  const popup = await Popup.open(popupPage, extensionId, '/mount', {
    detached: true,
    tabId,
  })
  const banner = popup.mount.banner('noConfig')
  await expect(banner).toBeVisible()

  await popup.mount.bannerDismiss().click()
  await expect(banner).toBeHidden()

  await popupPage.reload()
  await expect(
    popupPage.getByText(uiTextPart('mountPage.libraryEmpty'))
  ).toBeVisible()
  await expect(banner).toBeHidden()
})

test('Enable on the not-enabled banner sets up the site and connects the page', async ({
  context,
  page,
  extensionId,
  da,
}) => {
  await applyProfile(context, da, {})
  await new IntegrationPage(page).open(`${ORIGIN}/watch/`, 'native-video.html')
  const tabId = await getTabId(context)

  const popupPage = await context.newPage()
  const popup = await Popup.open(popupPage, extensionId, '/mount', {
    detached: true,
    tabId,
  })
  const banner = popup.mount.banner('noConfig')
  await expect(banner).toBeVisible()

  await popup.mount.bannerCta().click()

  await da.mount.waitForRegistration(`${ORIGIN}/*`, 5_000)
  await expect(banner).toBeHidden()
  await expect(popup.mount.mountHint()).toBeVisible()
})

test('a page that has not connected yet says so and Reload connects it', async ({
  context,
  page,
  extensionId,
  da,
}) => {
  await seedManualMountConfig(context, da)

  // The content script runs at document_idle, so a parser-blocking script that
  // never arrives keeps the first load from ever connecting.
  let scriptRequests = 0
  await page.route(`${ORIGIN}/slow.js`, async (route) => {
    scriptRequests += 1
    if (scriptRequests === 1) {
      return
    }
    await route.fulfill({ contentType: 'text/javascript', body: '' })
  })
  await page.route(`${ORIGIN}/watch/`, (route) =>
    route.fulfill({
      contentType: 'text/html; charset=utf-8',
      body: '<!doctype html><script src="/slow.js"></script><video></video>',
    })
  )
  await page.goto(`${ORIGIN}/watch/`, { waitUntil: 'commit' })
  const tabId = await getTabId(context)

  const popupPage = await context.newPage()
  const popup = await Popup.open(popupPage, extensionId, '/mount', {
    detached: true,
    tabId,
  })
  const banner = popup.mount.banner('pending')
  await expect(banner).toBeVisible()
  await expect(popup.mount.bannerDismiss()).toBeHidden()

  await popup.mount.bannerCta().click()

  await expect(banner).toBeHidden()
  await expect(popup.mount.mountHint()).toBeVisible()
})

test('an empty library on a connected page explains how to mount', async ({
  context,
  page,
  extensionId,
  da,
}) => {
  await seedManualMountConfig(context, da)
  await new IntegrationPage(page).open(`${ORIGIN}/watch/`, 'native-video.html')
  const tabId = await getTabId(context)

  const popupPage = await context.newPage()
  const popup = await Popup.open(popupPage, extensionId, '/mount', {
    detached: true,
    tabId,
  })

  await expect(popup.mount.mountHint()).toBeVisible()
  await expect(popup.mount.mountHint()).toHaveText(
    uiTextPart('mountPage.emptyMountHint')
  )
})
