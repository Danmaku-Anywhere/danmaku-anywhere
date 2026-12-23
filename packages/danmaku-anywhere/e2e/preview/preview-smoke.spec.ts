import { expect, type Page, test } from '@playwright/test'
import { attachConsoleWatcher } from '../setup/consoleWatcher'

/**
 * Opens the built standalone preview the way a reviewer does and lets the
 * extension match the mock site by itself.
 *
 * Asserts that `/` lands on the featured episode with its danmaku on screen,
 * that going to the next episode swaps in that episode's danmaku, that the
 * toolbar button opens the popup, and that nothing logs an error.
 */

const SHOW = '葬送的甲方'
const DANMAKU_TIMEOUT_MS = 25_000

// The mock DanDanPlay adds one of these to every episode at each tenth second.
function timeMarks(page: Page, episode: string) {
  return page
    .locator('#danmaku-anywhere-player .da-danmaku')
    .filter({ hasText: new RegExp(`^${SHOW} ${episode} \\d+s$`) })
}

test('the preview matches episodes, swaps danmaku and opens the popup', async ({
  context,
  page,
}) => {
  const consoleWatcher = attachConsoleWatcher(context)
  // Locators cannot see into the closed shadow root the danmaku are drawn in.
  await page.addInitScript(() => {
    const attachShadow = Element.prototype.attachShadow
    Element.prototype.attachShadow = function (init) {
      return attachShadow.call(this, { ...init, mode: 'open' })
    }
  })

  await page.goto('/')
  await expect(page).toHaveURL(/\/watch\/freelancer\/1\/1$/)
  await expect(timeMarks(page, 'S1E1').first()).toBeVisible({
    timeout: DANMAKU_TIMEOUT_MS,
  })

  await page.locator('.ms-watch-actions .ms-cta').click()
  await expect(page).toHaveURL(/\/watch\/freelancer\/1\/2$/)
  await expect(timeMarks(page, 'S1E2').first()).toBeVisible({
    timeout: DANMAKU_TIMEOUT_MS,
  })
  await expect(timeMarks(page, 'S1E1')).toHaveCount(0)

  await page.locator('[data-preview-action="popup"]').click()
  await expect(
    page.frameLocator('.preview-popup iframe').getByTestId('popup-layout')
  ).toBeVisible()

  expect(consoleWatcher.getErrors()).toEqual([])
})
