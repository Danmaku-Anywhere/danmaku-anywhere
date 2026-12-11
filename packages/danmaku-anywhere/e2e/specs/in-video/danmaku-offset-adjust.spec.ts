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
 * The offset chip above the danmaku timeline. Shift+O pins it even with the
 * timeline turned off; arrow keys and dragging its value change the offset,
 * which the chip shows and the danmaku options keep; dragging its move handle
 * to the right docks it on the right for this site without touching the
 * offset; Esc unpins it. Asserts the chip, its text and stored values.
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
        showDanmakuTimeline: false,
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
  await expect(chip).toHaveCount(0)

  await page.keyboard.press('Shift+O')
  const value = integrationPage.offsetChipValue()
  await expect(chip).toBeVisible({ timeout: 5_000 })
  await expect(value).toHaveText(uiText('densityPlot.chipSync'))

  await page.keyboard.press('Shift+ArrowRight')
  await page.keyboard.press('Shift+ArrowRight')
  await page.keyboard.press('ArrowLeft')
  await expect(value).toHaveText('+190ms')
  await expect.poll(() => storedOffset(context)).toBe(190)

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
  await expect.poll(() => storedOffset(context)).toBeGreaterThan(1050)
  const dragged = await storedOffset(context)
  expect(dragged).toBeLessThan(1350)
  await expect(value).toHaveText(`+${dragged / 1000}s`)

  const before = await integrationPage.offsetChipMoveHandle().boundingBox()
  if (!before) {
    throw new Error('the move handle is not laid out')
  }
  const cx = before.x + before.width / 2
  const cy = before.y + before.height / 2
  await page.mouse.move(cx, cy)
  await page.mouse.down()
  await page.mouse.move(chart.x + chart.width - 40, cy - 80, { steps: 12 })
  await page.mouse.up()
  await expect.poll(() => storedChipSide(context)).toBe('right')
  await expect
    .poll(async () => (await chip.boundingBox())?.x ?? 0)
    .toBeGreaterThan(chart.x + chart.width / 2)
  expect(await storedOffset(context)).toBe(dragged)

  await page.keyboard.press('Escape')
  await expect(chip).toHaveCount(0)
})
