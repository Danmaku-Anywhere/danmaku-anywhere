import type { BrowserContext, Page } from '@playwright/test'
import { IntegrationPage } from '../../pom/IntegrationPage'
import type { DaClient } from '../../setup/daClient'
import { expect, test } from '../../setup/fixtures'
import {
  buildFixtureIntegrationPolicy,
  seedXPathIntegration,
} from '../../setup/integration'
import { routeMedia } from '../../setup/mediaRoute'
import { applyProfile } from '../../setup/profile'

/**
 * Dragging the offset chip moves the danmaku already on screen: on a paused
 * video, the same danmaku node slides left while the pointer is still down
 * and stays where the drag left it after release, while the comment the new
 * offset makes due appears. The chip starts halfway up the player and stays
 * hidden while the player is too small for it. Asserts danmaku node positions and
 * the chip's visibility.
 */

const ORIGIN = 'https://da-test.invalid'
const NATIVE_URL = `${ORIGIN}/native/`
const VIDEO_URL = `${ORIGIN}/media/sample-motion.webm`
const MOUNT_PATTERN = `${ORIGIN}/*`

const COMMENTS = [
  { p: '1,1,16777215,e2e-1', m: 'first' },
  { p: '2,1,16777215,e2e-2', m: 'second' },
  { p: '3,1,16777215,e2e-3', m: 'third' },
]

async function storedOffset(context: BrowserContext) {
  const [sw] = context.serviceWorkers()
  return sw.evaluate(async () => {
    const value = await chrome.storage.sync.get('danmakuOptions')
    const options = value.danmakuOptions as
      | { data: { offset: number } }
      | undefined
    return options?.data.offset ?? 0
  })
}

async function openPlayer(context: BrowserContext, page: Page, da: DaClient) {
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
    title: 'DA Harness Native Video',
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
  return integrationPage
}

async function hoverVideo(page: Page) {
  const video = await page.locator('video').boundingBox()
  if (!video) {
    throw new Error('the video is not laid out')
  }
  await page.mouse.move(video.x + video.width / 2, video.y + video.height / 2)
}

test('moves the danmaku on screen while the chip is dragged', async ({
  context,
  page,
  da,
}) => {
  const integrationPage = await openPlayer(context, page, da)
  await page.locator('video').evaluate((video: HTMLVideoElement) => {
    video.pause()
    video.currentTime = 2.8
  })
  const second = integrationPage.commentElements().filter({ hasText: 'second' })
  await expect(second).toBeVisible({ timeout: 5_000 })
  const node = await second.elementHandle()
  if (!node) {
    throw new Error('the danmaku is not on screen')
  }
  const xOf = async () => (await node.boundingBox())?.x ?? Number.NaN
  const startX = await xOf()

  await hoverVideo(page)
  const value = integrationPage.offsetChipValue()
  await expect(integrationPage.offsetChip()).toBeVisible({ timeout: 5_000 })
  const chart = await integrationPage.densityChart().boundingBox()
  const chip = await value.boundingBox()
  if (!chart || !chip) {
    throw new Error('the timeline or the chip is not laid out')
  }
  const x = chip.x + chip.width / 2
  const y = chip.y + chip.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  // A fifth of the 5 s video to the left plays the danmaku a second earlier.
  await page.mouse.move(x - chart.width / 5, y, { steps: 8 })

  await expect.poll(xOf).toBeLessThan(startX - 50)
  expect(await node.evaluate((el) => el.isConnected)).toBe(true)

  await page.mouse.up()
  await expect.poll(() => storedOffset(context)).toBeLessThan(-850)
  const releasedX = await xOf()
  expect(releasedX).toBeLessThan(startX - 50)
  await page.waitForTimeout(500)
  expect(await node.evaluate((el) => el.isConnected)).toBe(true)
  expect(Math.abs((await xOf()) - releasedX)).toBeLessThan(2)
  await expect(
    integrationPage.commentElements().filter({ hasText: 'third' })
  ).toBeVisible()
})

test('starts halfway up the player and hides while the player is too small', async ({
  context,
  page,
  da,
}) => {
  const integrationPage = await openPlayer(context, page, da)
  const chip = integrationPage.offsetChip()
  await hoverVideo(page)
  await expect(chip).toBeVisible({ timeout: 5_000 })
  const video = await page.locator('video').boundingBox()
  const box = await chip.boundingBox()
  if (!video || !box) {
    throw new Error('the video or the chip is not laid out')
  }
  expect(
    Math.abs(box.y + box.height / 2 - (video.y + video.height / 2))
  ).toBeLessThan(box.height)

  await page.setViewportSize({ width: 320, height: 480 })
  await hoverVideo(page)
  await expect(chip).toBeHidden()

  await page.setViewportSize({ width: 1280, height: 720 })
  await hoverVideo(page)
  await expect(chip).toBeVisible({ timeout: 5_000 })
})
