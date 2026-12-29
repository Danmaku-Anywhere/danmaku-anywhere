import { defaultDanmakuOptions } from '../../../src/common/options/danmakuOptions/constant'
import { LATEST_DANMAKU_OPTIONS_VERSION } from '../../../src/common/options/danmakuOptions/version'
import { IntegrationPage } from '../../pom/IntegrationPage'
import { expect, test } from '../../setup/fixtures'
import {
  buildFixtureIntegrationPolicy,
  seedXPathIntegration,
} from '../../setup/integration'
import { routeMedia } from '../../setup/mediaRoute'
import { applyProfile } from '../../setup/profile'

/**
 * The skip button follows the time offset. A comment at 0:30 points to 1:00
 * and the danmaku play 20 s late, so the button is offered from 0:50 to 1:20
 * of the video and jumps to 1:20. Asserts the button at 1:05, where it would
 * be gone without the offset, the time on it, and the video's time after a
 * click.
 */

const ORIGIN = 'https://da-test.invalid'
const NATIVE_URL = `${ORIGIN}/native/`
const VIDEO_URL = `${ORIGIN}/media/sample-motion.webm`
const MOUNT_PATTERN = `${ORIGIN}/*`

const COMMENTS = [{ p: '30,1,16777215,e2e-1', m: '空降1:00' }]

test('the skip button jumps to where the danmaku play', async ({
  context,
  page,
  da,
}) => {
  await applyProfile(context, da, {
    extensionOptions: { matchLocalDanmaku: true },
    rawStorage: [
      {
        area: 'sync',
        key: 'danmakuOptions',
        value: {
          data: { ...defaultDanmakuOptions, offset: 20_000 },
          version: LATEST_DANMAKU_OPTIONS_VERSION,
        },
      },
    ],
  })
  await da.episode.addCustom({
    title: 'DA Harness Native Video',
    comments: COMMENTS,
    commentCount: COMMENTS.length,
    schemaVersion: 4,
  })
  await seedXPathIntegration(da, {
    patterns: [MOUNT_PATTERN],
    policy: buildFixtureIntegrationPolicy(),
  })
  await da.mount.waitForRegistration(MOUNT_PATTERN, 5_000)

  const integrationPage = new IntegrationPage(page)
  await page.bringToFront()
  await routeMedia(page, VIDEO_URL, 'media/segment-3min.webm')
  await integrationPage.open(NATIVE_URL, 'native-video-file.html')
  await da.mount.waitForMount(undefined, 15_000)

  await integrationPage.setVideoTime(65)
  await integrationPage.playVideo()

  const skipButton = integrationPage.skipButton()
  await expect(skipButton).toBeVisible()
  await expect(skipButton).toHaveText(/01:20/)

  await skipButton.click()
  await expect(skipButton).toBeHidden()
  await expect
    .poll(() =>
      integrationPage
        .video()
        .evaluate((video: HTMLVideoElement) => video.currentTime)
    )
    .toBeGreaterThanOrEqual(80)
})
