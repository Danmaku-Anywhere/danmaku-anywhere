import type { BrowserContext } from '@playwright/test'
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
 * The danmaku timeline follows the time offset. With danmaku set to play
 * 2 s late on a 5 s video, the density curve is drawn two fifths of the bar to
 * the right; changing the offset to 1 s early moves it a fifth to the left.
 * Asserts the curve's rendered position against the bar.
 */

const ORIGIN = 'https://da-test.invalid'
const NATIVE_URL = `${ORIGIN}/native/`
const VIDEO_URL = `${ORIGIN}/media/sample-motion.webm`
const MOUNT_PATTERN = `${ORIGIN}/*`
const VIDEO_DURATION_S = 5

const EPISODE_TITLE = 'DA Harness Native Video'
const COMMENTS = [
  { p: '1,1,16777215,e2e-1', m: 'first' },
  { p: '2,1,16777215,e2e-2', m: 'second' },
  { p: '3,1,16777215,e2e-3', m: 'third' },
]

function danmakuOptionsWithOffset(offset: number) {
  return {
    data: { ...defaultDanmakuOptions, offset },
    version: LATEST_DANMAKU_OPTIONS_VERSION,
  }
}

async function setOffset(context: BrowserContext, offset: number) {
  const [sw] = context.serviceWorkers()
  await sw.evaluate(
    (value) => chrome.storage.sync.set({ danmakuOptions: value }),
    danmakuOptionsWithOffset(offset)
  )
}

async function curveShift(page: IntegrationPage): Promise<number> {
  const chart = await page.densityChart().boundingBox()
  const curve = await page.densityCurve().boundingBox()
  if (!chart || !curve) {
    throw new Error('the density chart is not laid out')
  }
  return (curve.x - chart.x) / chart.width
}

test('the danmaku timeline is drawn where the danmaku play', async ({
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
        value: danmakuOptionsWithOffset(2000),
      },
    ],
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

  await integrationPage.movePointerOverVideo()
  await expect(integrationPage.densityChart()).toBeVisible()
  await expect
    .poll(() => curveShift(integrationPage))
    .toBeCloseTo(2 / VIDEO_DURATION_S, 2)

  await setOffset(context, -1000)
  await expect
    .poll(() => curveShift(integrationPage))
    .toBeCloseTo(-1 / VIDEO_DURATION_S, 2)
})
