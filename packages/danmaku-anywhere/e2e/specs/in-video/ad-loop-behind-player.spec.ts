import { IntegrationPage } from '../../pom/IntegrationPage'
import { expect, test } from '../../setup/fixtures'
import {
  buildFixtureIntegrationPolicy,
  seedXPathIntegration,
} from '../../setup/integration'
import { routeMedia } from '../../setup/mediaRoute'
import { applyProfile } from '../../setup/profile'

/**
 * A muted ad video looping behind the real player, added to the page first,
 * does not take the danmaku. With the real video at 30 s and the ad looping
 * through its first 5 s, the danmaku on screen are the ones due at 29 s, not
 * the opening ones. Asserts the rendered danmaku text.
 */

const ORIGIN = 'https://da-test.invalid'
const PAGE_URL = `${ORIGIN}/ad-loop/`
const VIDEO_URL = `${ORIGIN}/media/sample-motion.webm`
const MOUNT_PATTERN = `${ORIGIN}/*`

const COMMENTS = [
  { p: '1,1,16777215,e2e-1', m: 'opening' },
  { p: '29,1,16777215,e2e-2', m: 'episode' },
]

test('danmaku follow the real video, not the ad looping behind it', async ({
  context,
  page,
  da,
}) => {
  await applyProfile(context, da, {
    extensionOptions: { matchLocalDanmaku: true },
  })
  await da.episode.addCustom({
    title: 'DA Integration Test',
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
  await integrationPage.open(PAGE_URL, 'ad-loop-behind-player.html')
  await expect
    .poll(() =>
      page
        .getByTestId('da-ad-video')
        .evaluate((v: HTMLVideoElement) => !v.paused && v.currentTime > 0)
    )
    .toBe(true)
  await da.mount.waitForMount(undefined, 15_000)

  await integrationPage.setVideoTime(30)

  const comments = integrationPage.commentElements()
  await expect(comments.filter({ hasText: 'episode' })).toBeVisible({
    timeout: 5_000,
  })
  await expect(comments.filter({ hasText: 'opening' })).toHaveCount(0)
})
