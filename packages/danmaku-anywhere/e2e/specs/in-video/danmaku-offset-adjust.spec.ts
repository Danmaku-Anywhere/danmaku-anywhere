import type { BrowserContext } from '@playwright/test'
import { IntegrationPage } from '../../pom/IntegrationPage'
import { expect, test } from '../../setup/fixtures'
import { uiText } from '../../setup/i18n'
import {
  buildFixtureIntegrationPolicy,
  seedXPathIntegration,
} from '../../setup/integration'
import { routeMedia } from '../../setup/mediaRoute'
import { applyProfile } from '../../setup/profile'

/**
 * The offset chip above the danmaku timeline. Dragging its value sideways
 * changes the offset, which the chip shows and the danmaku options keep;
 * dragging its move handle, which stays under the pointer, docks it on the
 * right for this site without touching the offset; a double-click resets the
 * offset. The options button opens the menu above the chip, where "Reset
 * position" docks it back on the left. A press held still opens nothing, a
 * right-click opens the menu and Esc closes it; a second right-click closes
 * it for the browser's own menu, and
 * "Hide this control" removes the chip and turns its setting off. Asserts the
 * chip, its menu, its text and stored values.
 */

const ORIGIN = 'https://da-test.invalid'
const NATIVE_URL = `${ORIGIN}/native/`
const VIDEO_URL = `${ORIGIN}/media/sample-motion.webm`
const MOUNT_PATTERN = `${ORIGIN}/*`

const EPISODE_TITLE = 'DA Harness Native Video'
const COMMENTS = [
  { p: '1,1,16777215,e2e-1', m: 'first' },
  { p: '2,1,16777215,e2e-2', m: 'second' },
  { p: '3,1,16777215,e2e-3', m: 'third' },
]

async function stored<T>(
  context: BrowserContext,
  read: () => Promise<T>
): Promise<T> {
  const [sw] = context.serviceWorkers()
  return sw.evaluate(read)
}

function storedOffset(context: BrowserContext) {
  return stored(context, async () => {
    const value = await chrome.storage.sync.get('danmakuOptions')
    const options = value.danmakuOptions as
      | { data: { offset: number } }
      | undefined
    return options?.data.offset ?? 0
  })
}

function storedShowOffsetChip(context: BrowserContext) {
  return stored(context, async () => {
    const value = await chrome.storage.sync.get('extensionOptions')
    const options = value.extensionOptions as
      | { data: { playerOptions: { showOffsetChip?: boolean } } }
      | undefined
    return options?.data.playerOptions.showOffsetChip
  })
}

function storedChipSide(context: BrowserContext) {
  return stored(context, async () => {
    const value = await chrome.storage.local.get('offsetChip')
    const state = value.offsetChip as
      | { positions?: Record<string, { side: string }> }
      | undefined
    return state?.positions?.['da-test.invalid']?.side ?? null
  })
}

test('adjusts the danmaku offset with the chip', async ({
  context,
  page,
  da,
}) => {
  await applyProfile(context, da, {
    extensionOptions: {
      matchLocalDanmaku: true,
      playerOptions: {
        showSkipButton: true,
        showDanmakuTimeline: true,
        showOffsetChip: true,
        enableFullscreenInteraction: true,
      },
    },
  })
  await da.episode.addCustom({
    title: EPISODE_TITLE,
    comments: COMMENTS,
    commentCount: COMMENTS.length,
    schemaVersion: 4,
  })
  await seedXPathIntegration(da, {
    patterns: [MOUNT_PATTERN],
    name: 'da-e2e',
    policy: buildFixtureIntegrationPolicy(),
  })
  await da.mount.waitForRegistration(MOUNT_PATTERN, 5_000)

  const integrationPage = new IntegrationPage(page)
  await page.bringToFront()
  await routeMedia(page, VIDEO_URL, 'media/sample-motion.webm')
  await integrationPage.open(NATIVE_URL, 'native-video-file.html')
  await da.mount.waitForMount(undefined, 15_000)
  const chip = integrationPage.offsetChip()
  const value = integrationPage.offsetChipValue()
  const video = await page.locator('video').boundingBox()
  if (!video) {
    throw new Error('the video is not laid out')
  }
  await page.mouse.move(video.x + video.width / 2, video.y + video.height / 2)
  await expect(chip).toBeVisible({ timeout: 5_000 })
  await expect(value).toHaveText(uiText('densityPlot.chipSync'))

  const chart = await integrationPage.densityChart().boundingBox()
  const start = await value.boundingBox()
  if (!chart || !start) {
    throw new Error('the timeline or the chip is not laid out')
  }
  const x = start.x + start.width / 2
  const y = start.y + start.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + chart.width / 5, y, { steps: 8 })
  await page.mouse.up()
  // A fifth of a 5 s video moves the danmaku about one second later.
  await expect.poll(() => storedOffset(context)).toBeGreaterThan(850)
  const dragged = await storedOffset(context)
  expect(dragged).toBeLessThan(1150)
  await expect(value).toHaveText(`+${dragged / 1000}s`)

  const moveHandle = integrationPage.offsetChipMoveHandle()
  // hover() waits for the chip to finish springing back from the drag.
  await moveHandle.hover()
  const before = await moveHandle.boundingBox()
  if (!before) {
    throw new Error('the move handle is not laid out')
  }
  const grabX = before.x + before.width / 2
  const grabY = before.y + before.height / 2
  await page.mouse.down()
  await page.mouse.move(grabX + 40, grabY - 30, { steps: 6 })
  await expect
    .poll(async () => {
      const box = await moveHandle.boundingBox()
      if (!box) {
        return Number.POSITIVE_INFINITY
      }
      return Math.hypot(
        box.x + box.width / 2 - (grabX + 40),
        box.y + box.height / 2 - (grabY - 30)
      )
    })
    .toBeLessThan(3)
  await page.mouse.move(chart.x + chart.width - 40, before.y - 80, {
    steps: 12,
  })
  await page.mouse.up()
  await expect.poll(() => storedChipSide(context)).toBe('right')
  await expect
    .poll(async () => (await chip.boundingBox())?.x ?? 0)
    .toBeGreaterThan(chart.x + chart.width / 2)
  expect(await storedOffset(context)).toBe(dragged)

  await value.dblclick()
  await expect(value).toHaveText(uiText('densityPlot.chipSync'))
  await expect.poll(() => storedOffset(context)).toBe(0)

  const resetPosition = integrationPage.offsetChipMenuItem(
    uiText('densityPlot.menuResetPosition')
  )
  await integrationPage.offsetChipOptions().click()
  await expect(resetPosition).toBeVisible()
  const menu = await integrationPage.offsetChipMenu().boundingBox()
  const docked = await chip.boundingBox()
  if (!menu || !docked) {
    throw new Error('the menu or the chip is not laid out')
  }
  expect(menu.y + menu.height).toBeLessThanOrEqual(docked.y)
  expect(menu.x + menu.width).toBeCloseTo(docked.x + docked.width, 0)
  await resetPosition.click()
  await expect.poll(() => storedChipSide(context)).toBeNull()
  await expect
    .poll(async () => (await chip.boundingBox())?.x ?? chart.width)
    .toBeLessThan(chart.x + chart.width / 2)

  const hide = integrationPage.offsetChipMenuItem(
    uiText('densityPlot.menuHide')
  )
  await value.hover()
  await page.mouse.down()
  await page.waitForTimeout(800)
  await page.mouse.up()
  await expect(hide).toHaveCount(0)
  expect(await storedOffset(context)).toBe(0)

  await value.click({ button: 'right' })
  await expect(hide).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(hide).toHaveCount(0)
  await value.click({ button: 'right' })
  await expect(hide).toBeVisible()
  await value.click({ button: 'right' })
  await expect(hide).toHaveCount(0)
  await page.keyboard.press('Escape')

  await value.click({ button: 'right' })
  await hide.click()
  await expect.poll(() => storedShowOffsetChip(context)).toBe(false)
  await expect(chip).toHaveCount(0)
})
