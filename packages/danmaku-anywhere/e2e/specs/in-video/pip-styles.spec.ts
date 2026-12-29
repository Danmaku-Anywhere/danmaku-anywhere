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
 * the window when the page behind it is scrolled, that holding Shift+P keeps
 * the window open, and that pressing it again brings the video and danmaku
 * back. The last cases use a site with a strict content security policy: files
 * its style sheet names by relative address still resolve, the extension's
 * fonts load from the extension, and the site's control bar, which follows the
 * video, can be clicked after the window closes. When the site puts a new video
 * in its player while the window is open, danmaku play over that one afterwards,
 * and the overlay and the shortcut follow it even when it is paused.
 */

const ORIGIN = 'https://da-test.invalid'
const NATIVE_URL = `${ORIGIN}/native/`
const VIDEO_URL = `${ORIGIN}/media/sample-motion.webm`
const MOUNT_PATTERN = `${ORIGIN}/*`

// Served by the harness server in playwright.config.ts.
const SERVER_ORIGIN = 'http://localhost:8889'
const CONTROL_BAR_URL = `${SERVER_ORIGIN}/sites/native-video-control-bar.html`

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

async function seedDanmaku(
  context: BrowserContext,
  da: DaClient,
  customCss: string,
  mountPattern: string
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
    patterns: [mountPattern],
    policy: buildFixtureIntegrationPolicy(),
  })
  await da.mount.waitForRegistration(mountPattern, 5_000)
}

async function openPageWithDanmaku(
  context: BrowserContext,
  page: Page,
  da: DaClient,
  customCss: string
) {
  await seedDanmaku(context, da, customCss, MOUNT_PATTERN)

  const integrationPage = new IntegrationPage(page)
  await page.bringToFront()
  await routeMedia(page, VIDEO_URL, 'media/segment-3min.webm')
  await integrationPage.open(NATIVE_URL, 'native-video-file.html')
  await da.mount.waitForMount(undefined, 15_000)
  return integrationPage
}

async function openControlBarPage(
  context: BrowserContext,
  page: Page,
  da: DaClient
) {
  await seedDanmaku(context, da, '', `${SERVER_ORIGIN}/*`)
  await page.bringToFront()
  await page.goto(CONTROL_BAR_URL)
  await da.mount.waitForMount(undefined, 15_000)
  const integrationPage = new IntegrationPage(page)
  await integrationPage.setVideoTime(20)
  await integrationPage.playVideo()
  await expect(integrationPage.commentElements().first()).toBeVisible()
  await context.unrouteAll()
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

function readPipFonts() {
  const pip = window.documentPictureInPicture?.window
  const statuses = Array.from(pip?.document.fonts ?? [], (font) => font.status)
  return {
    loaded: statuses.includes('loaded'),
    failed: statuses.includes('error'),
  }
}

function readPipVideoBackground() {
  const pip = window.documentPictureInPicture?.window
  const video = pip?.document.querySelector('video')
  if (!pip || !video) {
    return null
  }
  return pip.getComputedStyle(video).backgroundImage
}

function rebuildPlayer() {
  const pip = window.documentPictureInPicture?.window
  const oldVideo = pip?.document.querySelector('video')
  if (!oldVideo) {
    throw new Error('no video in the picture-in-picture window')
  }
  const newVideo = document.createElement('video')
  newVideo.src = oldVideo.src
  newVideo.muted = oldVideo.muted
  newVideo.loop = oldVideo.loop
  newVideo.autoplay = oldVideo.autoplay
  newVideo.dataset.testid = oldVideo.dataset.testid
  document.querySelector('.player')?.replaceChildren(newVideo)
}

function pauseAllVideos() {
  const pip = window.documentPictureInPicture?.window
  document.querySelector('video')?.pause()
  pip?.document.querySelector('video')?.pause()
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

  await page.keyboard.down('Shift')
  await page.keyboard.down('P')
  await expect.poll(() => page.evaluate(readPipDanmaku)).not.toBeNull()
  await expect(integrationPage.video()).toHaveCount(0)
  await page.keyboard.down('P')
  await page.keyboard.up('P')
  await page.keyboard.up('Shift')

  await page.keyboard.press('Shift+P')
  await expect(integrationPage.video()).toBeVisible()
  await expect(integrationPage.commentElements().first()).toBeVisible()
  expect(
    await page.evaluate(() => window.documentPictureInPicture?.window ?? null)
  ).toBeNull()
})

test.describe('on a site served over the network', () => {
  // Requests of the picture-in-picture window hang when they are routed, so
  // this page comes from the harness server.
  test.use({ allowedNetworkOrigins: ['localhost:8889'] })

  test('style sheet addresses resolve and the video goes back under the control bar', async ({
    context,
    page,
    da,
  }) => {
    const integrationPage = await openControlBarPage(context, page, da)
    const siteFonts: string[] = []
    context.on('request', (request) => {
      const url = request.url()
      if (url.startsWith(SERVER_ORIGIN) && url.includes('.woff')) {
        siteFonts.push(url)
      }
    })
    await page.keyboard.press('Shift+P')
    await expect
      .poll(() => page.evaluate(readPipVideoBackground))
      .toBe(`url("${SERVER_ORIGIN}/sites/player/img/backdrop.svg")`)
    await expect.poll(() => page.evaluate(readPipDanmaku)).not.toBeNull()
    await expect
      .poll(() => page.evaluate(readPipFonts))
      .toEqual({ loaded: true, failed: false })
    expect(siteFonts).toEqual([])

    await page.keyboard.press('Shift+P')
    await expect(integrationPage.video()).toBeVisible()
    const siteButton = page.getByTestId('da-site-control')
    await siteButton.click()
    await expect(siteButton).toBeFocused()
  })

  test('danmaku play on a video the site swapped in behind the window', async ({
    context,
    page,
    da,
  }) => {
    const integrationPage = await openControlBarPage(context, page, da)
    await page.keyboard.press('Shift+P')
    await expect.poll(() => page.evaluate(readPipDanmaku)).not.toBeNull()

    await page.evaluate(rebuildPlayer)
    await integrationPage.setVideoTime(40)

    await page.keyboard.press('Shift+P')
    await expect(integrationPage.video()).toHaveCount(1)
    const videoBox = await integrationPage.videoBox()
    const overlay = page.locator('#danmaku-anywhere-manager-container')
    await expect.poll(() => overlay.boundingBox()).toEqual(videoBox)
    await expect(integrationPage.commentElements().first()).toBeVisible()
  })

  test('the overlay and the shortcut move to a swapped-in video that is paused', async ({
    context,
    page,
    da,
  }) => {
    const integrationPage = await openControlBarPage(context, page, da)
    await page.keyboard.press('Shift+P')
    await expect.poll(() => page.evaluate(readPipDanmaku)).not.toBeNull()
    await page.evaluate(rebuildPlayer)
    await page.evaluate(pauseAllVideos)

    await page.keyboard.press('Shift+P')
    const videoBox = await integrationPage.videoBox()
    const overlay = page.locator('#danmaku-anywhere-manager-container')
    await expect.poll(() => overlay.boundingBox()).toEqual(videoBox)

    await page.keyboard.press('Shift+P')
    await expect(integrationPage.video()).toHaveCount(0)
    await expect.poll(() => page.evaluate(readPipOverlayGap)).not.toBeNull()
  })
})
