import type { BrowserContext } from '@playwright/test'
import { IntegrationPage } from '../../pom/IntegrationPage'
import { expect, test } from '../../setup/fixtures'
import {
  buildFixtureIntegrationPolicy,
  seedXPathIntegration,
} from '../../setup/integration'
import { routeMedia } from '../../setup/mediaRoute'
import { applyProfile } from '../../setup/profile'

/**
 * The touch mode of the offset chip. A mouse click on the chip leaves it a
 * plain drag control, but a finger tap opens the alignment strip in its
 * place. Dragging the strip a fifth of its width on a 5 s video moves the
 * danmaku about a second later, a double tap on the value puts it back at
 * zero, and a sideways trackpad swipe of the same fifth moves it a second
 * again, each shown in the strip and kept in the danmaku options; Done
 * closes the strip and the chip shows the new offset.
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

function storedOffset(context: BrowserContext) {
  const [sw] = context.serviceWorkers()
  return sw.evaluate(async () => {
    const value = await chrome.storage.sync.get('danmakuOptions')
    const options = value.danmakuOptions as
      | { data: { offset: number } }
      | undefined
    return options?.data.offset ?? 0
  })
}

test('lines up the danmaku with the alignment strip on a touch screen', async ({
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
  const strip = integrationPage.alignmentStrip()
  await integrationPage.movePointerOverVideo()
  await expect(chip).toBeVisible({ timeout: 5_000 })

  await value.click()
  await expect(strip).toBeHidden()

  await integrationPage.touchTap(value)
  await expect(strip).toBeVisible()
  await expect(chip).toBeHidden()
  await expect(integrationPage.alignmentStripValue()).toHaveText('0s')

  const box = await strip.boundingBox()
  if (!box) {
    throw new Error('the alignment strip is not laid out')
  }
  const y = box.y + box.height * 0.7
  const x = box.x + box.width / 3
  await integrationPage.touchDrag({ x, y }, { x: x + box.width / 5, y })
  await expect.poll(() => storedOffset(context)).toBeGreaterThan(850)
  const dragged = await storedOffset(context)
  expect(dragged).toBeLessThan(1150)
  await expect(integrationPage.alignmentStripValue()).toHaveText(
    `+${dragged / 1000}s`
  )
  await expect(strip).toBeVisible()

  await expect(async () => {
    await integrationPage.touchTap(integrationPage.alignmentStripValue())
    await integrationPage.touchTap(integrationPage.alignmentStripValue())
    await expect(integrationPage.alignmentStripValue()).toHaveText('0s', {
      timeout: 500,
    })
  }).toPass({ timeout: 5_000 })
  await expect.poll(() => storedOffset(context)).toBe(0)

  await page.mouse.move(x, y)
  await page.mouse.wheel(-box.width / 5, 0)
  await expect.poll(() => storedOffset(context)).toBeGreaterThan(850)
  const swiped = await storedOffset(context)
  expect(swiped).toBeLessThan(1150)
  await expect(integrationPage.alignmentStripValue()).toHaveText(
    `+${swiped / 1000}s`
  )

  await integrationPage.touchTap(integrationPage.alignmentStripDone())
  await expect(strip).toBeHidden()
  await expect(chip).toBeVisible()
  await expect(value).toHaveText(`+${swiped / 1000}s`)
})
