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
 * The playhead's label points at the playhead even when the label has to
 * shift to stay on the timeline. Hovering the offset chip with the video at
 * its start and at its end shows the label, and its pointer is checked
 * against the playhead line's position.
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

async function pointerOffset(integrationPage: IntegrationPage) {
  const label = integrationPage.densityPlayheadLabel()
  await expect(label).toHaveCSS('opacity', '1')
  const pointerX = await label.evaluate((el) => {
    const box = el.getBoundingClientRect()
    return box.left + Number.parseFloat(getComputedStyle(el, '::after').left)
  })
  const line = await integrationPage.densityPlayhead().boundingBox()
  if (!line) {
    throw new Error('the playhead is not laid out')
  }
  return Math.abs(pointerX - (line.x + line.width / 2))
}

test('the playhead label points at the playhead at both ends of the video', async ({
  context,
  page,
  da,
}) => {
  const integrationPage = await openPlayer(context, page, da)
  for (const at of ['start', 'end'] as const) {
    await page.locator('video').evaluate((video: HTMLVideoElement, where) => {
      video.pause()
      video.currentTime = where === 'start' ? 0 : video.duration
    }, at)
    await hoverVideo(page)
    await expect(integrationPage.offsetChip()).toBeVisible({ timeout: 5_000 })
    await integrationPage.offsetChipValue().hover()
    await expect.poll(() => pointerOffset(integrationPage)).toBeLessThan(5)
    await hoverVideo(page)
  }
})
