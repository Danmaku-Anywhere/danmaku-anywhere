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
 * A seek brings back every danmaku still crossing the screen at the new time,
 * not only the recent ones. With the danmaku playing 7 s early, seeking a
 * paused video to 1 s shows a comment 7 s into its 10 s run as well as one
 * 1 s in, the older one further left. Asserts both nodes and their order.
 */

const ORIGIN = 'https://da-test.invalid'
const NATIVE_URL = `${ORIGIN}/native/`
const VIDEO_URL = `${ORIGIN}/media/sample-motion.webm`
const MOUNT_PATTERN = `${ORIGIN}/*`

const COMMENTS = [
  { p: '1,1,16777215,e2e-1', m: 'older' },
  { p: '7,1,16777215,e2e-2', m: 'newer' },
]

test('brings back every danmaku still on screen after a seek', async ({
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
          data: { ...defaultDanmakuOptions, offset: -7000 },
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
    name: 'da-e2e',
    policy: buildFixtureIntegrationPolicy(),
  })
  await da.mount.waitForRegistration(MOUNT_PATTERN, 5_000)

  const integrationPage = new IntegrationPage(page)
  await page.bringToFront()
  await routeMedia(page, VIDEO_URL, 'media/sample-motion.webm')
  await integrationPage.open(NATIVE_URL, 'native-video-file.html')
  await da.mount.waitForMount(undefined, 15_000)

  await page.locator('video').evaluate((video: HTMLVideoElement) => {
    video.pause()
    video.currentTime = 1
  })

  const older = integrationPage.commentElements().filter({ hasText: 'older' })
  const newer = integrationPage.commentElements().filter({ hasText: 'newer' })
  await expect(newer).toBeVisible({ timeout: 5_000 })
  await expect(older).toBeVisible({ timeout: 5_000 })
  await expect
    .poll(async () => {
      const olderBox = await older.boundingBox()
      const newerBox = await newer.boundingBox()
      if (!olderBox || !newerBox) {
        return Number.NaN
      }
      return newerBox.x - olderBox.x
    })
    .toBeGreaterThan(200)
})
