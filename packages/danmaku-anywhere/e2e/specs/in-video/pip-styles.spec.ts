import type { BrowserContext, Page } from '@playwright/test'
import { defaultDanmakuOptions } from '../../../src/common/options/danmakuOptions/constant'
import { LATEST_DANMAKU_OPTIONS_VERSION } from '../../../src/common/options/danmakuOptions/version'
import type {} from '../../../src/common/types/pip'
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
 * Danmaku look the same in the picture-in-picture window as on the page. Red
 * comments with custom letter spacing play on a real video, and Shift+P opens
 * the window. Asserts their colour, outline and spacing there, that a custom
 * CSS change reaches the open window, and that they are back on the page with
 * it once the window closes. Also asserts that the overlay covers the video in
 * the window when the page behind it is scrolled, and that pressing Shift+P
 * again closes the window and brings the video and danmaku back.
 */

const ORIGIN = 'https://da-test.invalid'
const NATIVE_URL = `${ORIGIN}/native/`
const VIDEO_URL = `${ORIGIN}/media/sample-motion.webm`
const MOUNT_PATTERN = `${ORIGIN}/*`

const COMMENTS = Array.from({ length: 160 }, (_, i) => ({
  p: `${i},1,16711680,e2e-${i}`,
  m: `red ${i}`,
}))

function danmakuOptions(customCss: string) {
  return {
    data: { ...defaultDanmakuOptions, useCustomCss: true, customCss },
    version: LATEST_DANMAKU_OPTIONS_VERSION,
  }
}

async function openPageWithDanmaku(
  context: BrowserContext,
  page: Page,
  da: DaClient,
  customCss: string
) {
  await applyProfile(context, da, {
    extensionOptions: { matchLocalDanmaku: true },
    rawStorage: [
      {
        area: 'sync',
        key: 'danmakuOptions',
        value: danmakuOptions(customCss),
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
  return integrationPage
}

function readPipOverlayGap() {
  const pip = window.documentPictureInPicture?.window
  const video = pip?.document.querySelector('video')
  const overlay = Array.from(
    pip?.document.querySelectorAll('*') ?? [],
    (element) =>
      element.shadowRoot?.querySelector('#danmaku-anywhere-manager-container')
  ).find(Boolean)
  if (!video || !overlay) {
    return null
  }
  const videoRect = video.getBoundingClientRect()
  const overlayRect = overlay.getBoundingClientRect()
  return {
    x: Math.round(overlayRect.x - videoRect.x),
    y: Math.round(overlayRect.y - videoRect.y),
  }
}

function readPipDanmaku() {
  const pip = window.documentPictureInPicture?.window
  if (!pip) {
    return null
  }
  const roots: ParentNode[] = [pip.document]
  for (const element of pip.document.querySelectorAll('*')) {
    if (element.shadowRoot) {
      roots.push(element.shadowRoot)
    }
  }
  const [danmaku] = roots.flatMap((root) => [
    ...root.querySelectorAll('.da-danmaku'),
  ])
  if (!danmaku) {
    return null
  }
  const { color, textShadow, letterSpacing } = pip.getComputedStyle(danmaku)
  return { color, outlined: textShadow !== 'none', letterSpacing }
}

test('danmaku keep their look in the picture-in-picture window', async ({
  context,
  page,
  da,
}) => {
  const integrationPage = await openPageWithDanmaku(
    context,
    page,
    da,
    '.da-danmaku { letter-spacing: 3px; }'
  )
  await integrationPage.setVideoTime(20)
  await integrationPage.playVideo()
  await expect(integrationPage.commentElements().first()).toBeVisible()

  await page.keyboard.press('Shift+P')
  const pipLook = () => page.evaluate(readPipDanmaku)
  await expect.poll(pipLook).toEqual({
    color: 'rgb(255, 0, 0)',
    outlined: true,
    letterSpacing: '3px',
  })

  await da.storage.setRaw(
    'sync',
    'danmakuOptions',
    danmakuOptions('.da-danmaku { letter-spacing: 6px; }')
  )
  await expect.poll(pipLook).toMatchObject({ letterSpacing: '6px' })

  await page.evaluate(() => {
    window.documentPictureInPicture?.window?.close()
  })
  const comment = integrationPage.commentElements().first()
  await expect(comment).toBeVisible()
  await expect(comment).toHaveCSS('letter-spacing', '6px')
})

test('the overlay covers the picture-in-picture video when the page is scrolled', async ({
  context,
  page,
  da,
}) => {
  await openPageWithDanmaku(context, page, da, '')
  await page.addStyleTag({ content: 'body { height: 3000px; }' })
  await page.evaluate(() => window.scrollTo(0, 400))
  expect(await page.evaluate(() => window.scrollY)).toBe(400)

  await page.keyboard.press('Shift+P')
  await expect
    .poll(() => page.evaluate(readPipOverlayGap))
    .toEqual({ x: 0, y: 0 })
})

test('pressing the shortcut again brings the video back to the page', async ({
  context,
  page,
  da,
}) => {
  const integrationPage = await openPageWithDanmaku(context, page, da, '')
  await integrationPage.setVideoTime(20)
  await integrationPage.playVideo()
  await expect(integrationPage.commentElements().first()).toBeVisible()

  await page.keyboard.press('Shift+P')
  await expect.poll(() => page.evaluate(readPipDanmaku)).not.toBeNull()
  await expect(integrationPage.video()).toHaveCount(0)

  await page.keyboard.press('Shift+P')
  await expect(integrationPage.video()).toBeVisible()
  await expect(integrationPage.commentElements().first()).toBeVisible()
  expect(
    await page.evaluate(() => window.documentPictureInPicture?.window ?? null)
  ).toBeNull()
})
