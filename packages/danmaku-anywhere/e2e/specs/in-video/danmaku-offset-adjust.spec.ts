import type { BrowserContext } from '@playwright/test'
import { formatOffset } from '../../../src/common/options/danmakuOptions/formatOffset'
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
 * The timing adjust mode on the danmaku timeline. Shift+O opens it even with
 * the timeline turned off; arrow keys and dragging the bar change the offset,
 * which the label shows and the danmaku options keep; Esc closes it and the
 * timeline goes away again. Asserts the bar, its label and the stored offset.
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

function offsetLabel(offset: string) {
  return uiText('densityPlot.offsetLabel', { offset })
}

async function storedOffset(context: BrowserContext): Promise<number> {
  const [sw] = context.serviceWorkers()
  return sw.evaluate(async () => {
    const stored = await chrome.storage.sync.get('danmakuOptions')
    const options = stored.danmakuOptions as
      | { data: { offset: number } }
      | undefined
    return options?.data.offset ?? 0
  })
}

test('adjusts the danmaku offset from the timeline', async ({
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
  await expect(integrationPage.densityChart()).toHaveCount(0)

  await page.keyboard.press('Shift+O')
  const bar = integrationPage.offsetAdjustBar()
  await expect(bar).toBeVisible({ timeout: 5_000 })
  await expect(integrationPage.offsetLabel()).toHaveText(offsetLabel('0ms'))

  await page.keyboard.press('Shift+ArrowRight')
  await page.keyboard.press('Shift+ArrowRight')
  await page.keyboard.press('ArrowLeft')
  await expect(integrationPage.offsetLabel()).toHaveText(offsetLabel('+190ms'))
  await expect.poll(() => storedOffset(context)).toBe(190)

  const box = await bar.boundingBox()
  if (!box) {
    throw new Error('the adjust bar is not laid out')
  }
  const y = box.y + box.height / 2
  await page.mouse.move(box.x + box.width / 2, y)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2 - box.width / 5, y, { steps: 5 })
  await page.mouse.up()
  // A fifth of a 5 s video moves the danmaku about one second earlier.
  await expect.poll(() => storedOffset(context)).toBeLessThan(-700)
  const dragged = await storedOffset(context)
  expect(dragged).toBeGreaterThan(-900)
  await expect(integrationPage.offsetLabel()).toHaveText(
    offsetLabel(formatOffset(dragged))
  )

  await page.keyboard.press('Escape')
  await expect(integrationPage.densityChart()).toHaveCount(0)
})
