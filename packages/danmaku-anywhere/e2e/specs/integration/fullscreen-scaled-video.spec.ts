import { IntegrationPage } from '../../pom/IntegrationPage'
import { expect, test } from '../../setup/fixtures'
import {
  FIXTURE_FIRST_TEXT,
  FIXTURE_SEEK_TIME_S,
  seedFixtureIntegration,
} from '../../setup/integration'

/**
 * A player that enters fullscreen and then scales its <video> with a CSS
 * transform, without resizing the video's layout box. Asserts the danmaku
 * overlay follows the scaled video to cover the whole screen, and returns to
 * the inline player after leaving fullscreen.
 */

const ORIGIN = 'https://da-test.invalid'
const PAGE_URL = `${ORIGIN}/scaled/`
const MOUNT_PATTERN = `${ORIGIN}/*`

// The overlay is shorter than the video by the display-area setting, so only
// its left edge, top and width track the video.
async function overlayMatchesVideo(integrationPage: IntegrationPage) {
  const videoBox = await integrationPage.videoBox()
  const overlayBox = await integrationPage.danmuContainer().boundingBox()
  if (!videoBox || !overlayBox) {
    return false
  }
  return (
    Math.abs(overlayBox.x - videoBox.x) < 1 &&
    Math.abs(overlayBox.y - videoBox.y) < 1 &&
    Math.abs(overlayBox.width - videoBox.width) < 1
  )
}

test('danmaku overlay follows a video the player scales after entering fullscreen', async ({
  context,
  page,
  da,
}) => {
  await seedFixtureIntegration(context, da, [MOUNT_PATTERN])

  const integrationPage = new IntegrationPage(page)
  await page.bringToFront()
  await integrationPage.open(PAGE_URL, 'native-video-scaled-fullscreen.html')

  await da.mount.waitForMount(undefined, 15_000)
  await integrationPage.playVideo()
  await integrationPage.setVideoTime(FIXTURE_SEEK_TIME_S)
  await da.danmakuRender.waitForRendered(FIXTURE_FIRST_TEXT)
  await expect(integrationPage.danmuContainer()).toBeVisible()
  expect(await overlayMatchesVideo(integrationPage)).toBe(true)

  await integrationPage.enterPlayerFullscreen()
  await expect
    .poll(async () => (await integrationPage.videoBox())?.width)
    .toBe(page.viewportSize()?.width)
  await expect.poll(() => overlayMatchesVideo(integrationPage)).toBe(true)

  await integrationPage.exitFullscreen()
  await expect
    .poll(async () => (await integrationPage.videoBox())?.width)
    .toBe(640)
  await expect.poll(() => overlayMatchesVideo(integrationPage)).toBe(true)
})
