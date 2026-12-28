import type { BrowserContext, Page } from '@playwright/test'
import { OptionsPage } from '../../pom/OptionsPage'
import { Popup } from '../../pom/Popup'
import { expect, test } from '../../setup/fixtures'
import { uiText, uiTextPart } from '../../setup/i18n'
import { applyProfile } from '../../setup/profile'

/**
 * The browser's own entry to the extension's options (the extensions page and
 * the toolbar icon's menu) opens the Settings list in a tab, even when another
 * popup page is already open in one, and a second use returns to that tab as
 * it was left. Asserts the address, that the list has no back arrow while a
 * sub-page does, and that both sit in a centred column of at most 640px.
 */

const WIDE_VIEWPORT = { width: 1400, height: 900 }
const COLUMN_WIDTH = 640

// The account card reads the auth session over the network.
test.beforeEach(async ({ context }) => {
  await context.route('**/auth/get-session*', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: 'null',
    })
  )
})

async function callOpenOptionsPage(context: BrowserContext): Promise<void> {
  const [sw] = context.serviceWorkers()
  const worker = sw ?? (await context.waitForEvent('serviceworker'))
  await worker.evaluate(() => chrome.runtime.openOptionsPage())
}

async function openOptionsTab(context: BrowserContext): Promise<Page> {
  const [opened] = await Promise.all([
    context.waitForEvent('page', { timeout: 5_000 }),
    callOpenOptionsPage(context),
  ])
  await opened.setViewportSize(WIDE_VIEWPORT)
  return opened
}

async function expectCentredColumn(options: OptionsPage): Promise<void> {
  await expect
    .poll(async () => {
      const box = await options.toolbar().boundingBox()
      return box && { x: box.x, width: box.width }
    })
    .toEqual({
      x: (WIDE_VIEWPORT.width - COLUMN_WIDTH) / 2,
      width: COLUMN_WIDTH,
    })
}

test('opens Settings in its own tab and returns to that tab', async ({
  context,
  page,
  extensionId,
  da,
}) => {
  await applyProfile(context, da, { providers: {} })
  await Popup.open(page, extensionId, '/providers', { detached: true })

  const opened = await openOptionsTab(context)
  const options = new OptionsPage(opened)
  await expect(opened).toHaveURL(/#\/options\?from=browser$/)
  await expect(options.title(uiText('optionsPage.name'))).toBeVisible()
  await expect(page).toHaveURL(/#\/providers$/)

  await options.openSubPage(uiTextPart('optionsPage.pages.player'))
  await expect(options.title(uiText('optionsPage.pages.player'))).toBeVisible()

  const pagesBefore = context.pages().length
  await page.bringToFront()
  await callOpenOptionsPage(context)
  await expect
    .poll(() => opened.evaluate(() => document.visibilityState))
    .toBe('visible')
  await expect(options.title(uiText('optionsPage.pages.player'))).toBeVisible()
  expect(context.pages()).toHaveLength(pagesBefore)
})

test('shows the list and its sub-pages in a centred column', async ({
  context,
  page,
  extensionId,
  da,
}) => {
  await applyProfile(context, da, { providers: {} })
  await Popup.open(page, extensionId, '/providers', { detached: true })

  const opened = await openOptionsTab(context)
  const options = new OptionsPage(opened)

  await expect(options.title(uiText('optionsPage.name'))).toBeVisible()
  await expect(options.backButton()).toHaveCount(0)
  await expectCentredColumn(options)

  await options.openSubPage(uiTextPart('optionsPage.pages.player'))
  await expect(options.title(uiText('optionsPage.pages.player'))).toBeVisible()
  await expectCentredColumn(options)

  await options.backButton().click()
  await expect(options.title(uiText('optionsPage.name'))).toBeVisible()
  await expect(options.backButton()).toHaveCount(0)
})
