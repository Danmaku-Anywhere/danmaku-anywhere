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
 * Custom CSS that widens danmaku still leaves them apart. A burst of comments
 * fills every row while the custom CSS adds letter spacing and padding, and
 * the video is seeked into the burst. Asserts that no two danmaku drawn in the
 * same row cover each other.
 */

const ORIGIN = 'https://da-test.invalid'
const NATIVE_URL = `${ORIGIN}/native/`
const VIDEO_URL = `${ORIGIN}/media/sample-motion.webm`
const MOUNT_PATTERN = `${ORIGIN}/*`

const COMMENTS = Array.from({ length: 80 }, (_, i) => ({
  p: `${(1 + i * 0.1).toFixed(2)},1,16777215,e2e-${i}`,
  m: `wide comment ${i}`,
}))

const CUSTOM_CSS = '.da-danmaku { letter-spacing: 8px; padding: 0 24px; }'

interface Box {
  text: string
  left: number
  right: number
  top: number
}

function overlapping(boxes: Box[]): string[] {
  const pairs: string[] = []
  for (const [i, a] of boxes.entries()) {
    for (const b of boxes.slice(i + 1)) {
      const sameRow = Math.abs(a.top - b.top) < 2
      const covered = Math.min(a.right, b.right) - Math.max(a.left, b.left)
      if (sameRow && covered > 1) {
        pairs.push(`${a.text} / ${b.text}`)
      }
    }
  }
  return pairs
}

test('danmaku widened by custom CSS do not cover each other', async ({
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
          data: {
            ...defaultDanmakuOptions,
            useCustomCss: true,
            customCss: CUSTOM_CSS,
          },
          version: LATEST_DANMAKU_OPTIONS_VERSION,
        },
      },
    ],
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

  await page.locator('video').evaluate(async (video: HTMLVideoElement) => {
    video.pause()
    video.currentTime = 9
    await new Promise((resolve) =>
      video.addEventListener('seeked', resolve, { once: true })
    )
  })
  const comments = integrationPage.commentElements()
  await expect(comments.first()).toBeVisible()
  await expect
    .poll(() => comments.count(), { timeout: 5_000 })
    .toBeGreaterThan(10)

  const boxes = await comments.evaluateAll((nodes) =>
    nodes.map((node) => {
      const rect = node.getBoundingClientRect()
      return {
        text: node.textContent ?? '',
        left: rect.left,
        right: rect.right,
        top: rect.top,
      }
    })
  )
  expect(overlapping(boxes)).toEqual([])
})
