import { expect, test } from '@playwright/test'
import { IntegrationPage } from '../pom/IntegrationPage'
import { uiText } from '../setup/i18n'

/**
 * Plays the mock site's one episode that is split into several videos, with
 * segment mode turned on in the offset chip's menu.
 *
 * Asserts that the site moves on to the second video by itself, and that the
 * chip and the danmaku there carry on from 2:00 instead of starting over.
 */

const EPISODE_PATH = '/watch/freelancer/1/3'
const DANMAKU_TIMEOUT_MS = 25_000

test('segment mode carries danmaku into the next part', async ({ page }) => {
  await page.addInitScript(() => {
    const attachShadow = Element.prototype.attachShadow
    Element.prototype.attachShadow = function (init) {
      return attachShadow.call(this, { ...init, mode: 'open' })
    }
  })
  const site = new IntegrationPage(page)
  const video = page.locator('.ms-player video')
  // The mock DanDanPlay adds one of these at each tenth second of the episode.
  const timeMarks = page
    .locator('#danmaku-anywhere-player .da-danmaku')
    .filter({ hasText: /S1E3 \d+s$/ })

  await page.goto(EPISODE_PATH)
  await expect(timeMarks.first()).toBeVisible({ timeout: DANMAKU_TIMEOUT_MS })

  await video.hover()
  await site.offsetChipOptions().click()
  await site
    .offsetChipMenu()
    .getByRole('menuitem', { name: uiText('densityPlot.segmentOn') })
    .click()
  await expect(site.offsetChipValue()).toHaveText('0:00')

  await page.locator('.ms-seek').fill('119')
  await expect(page).toHaveURL(`${EPISODE_PATH}/2`)
  await expect(video).toHaveAttribute('src', /#freelancer-1-3-part2$/)
  await expect(site.offsetChipValue()).toHaveText('2:00')
  await expect(timeMarks.first()).toHaveText(/S1E3 1[2-4]0s$/, {
    timeout: DANMAKU_TIMEOUT_MS,
  })
})
