import { IntegrationPage } from '../../pom/IntegrationPage'
import { expect, test } from '../../setup/fixtures'
import {
  buildFixtureIntegrationPolicy,
  seedXPathIntegration,
} from '../../setup/integration'
import { routeMedia } from '../../setup/mediaRoute'
import { applyProfile } from '../../setup/profile'

/**
 * A collapse pill shows the count at the current media time. Ten repeats of a
 * collapsed phrase are seeded, the video is seeked past all of them and then
 * back to just after the third. Asserts the pill reads ×10 and then ×3, so a
 * backward seek lowers the count instead of keeping the highest one seen.
 */

const ORIGIN = 'https://da-test.invalid'
const NATIVE_URL = `${ORIGIN}/native/`
const VIDEO_URL = `${ORIGIN}/media/sample-motion.webm`
const MOUNT_PATTERN = `${ORIGIN}/*`

const COMMENTS = Array.from({ length: 10 }, (_, i) => ({
  p: `${(2 + i * 0.2).toFixed(2)},1,16777215,e2e-${i}`,
  m: '逆天',
}))

test('a collapse pill count follows a backward seek', async ({
  context,
  page,
  da,
}) => {
  await applyProfile(context, da, {
    extensionOptions: { matchLocalDanmaku: true },
  })
  await da.episode.addCustom({
    title: 'DA Harness Native Video',
    comments: COMMENTS,
    commentCount: COMMENTS.length,
  })
  await seedXPathIntegration(da, {
    patterns: [MOUNT_PATTERN],
    name: 'da-e2e',
    policy: buildFixtureIntegrationPolicy(),
  })
  await da.mount.waitForRegistration(MOUNT_PATTERN, 5_000)

  const integrationPage = new IntegrationPage(page)
  await routeMedia(page, VIDEO_URL, 'media/person-akiyo.webm')
  await integrationPage.open(NATIVE_URL, 'native-video-file.html')
  await da.mount.waitForMount(undefined, 15_000)

  const video = page.locator('video')
  async function seek(time: number) {
    await video.evaluate(async (element: HTMLVideoElement, to: number) => {
      element.pause()
      element.currentTime = to
      await new Promise((resolve) =>
        element.addEventListener('seeked', resolve, { once: true })
      )
    }, time)
  }
  const count = integrationPage
    .commentElements()
    .locator('.dan-collapsed__count')

  await seek(4.5)
  await expect(count).toHaveText('×10')

  await seek(2.5)
  await expect(count).toHaveText('×3')
})
