import type { BrowserContext, FrameLocator, Page } from '@playwright/test'
import { IntegrationPage } from '../../pom/IntegrationPage'
import type { DaClient } from '../../setup/daClient'
import { expect, test } from '../../setup/fixtures'
import { uiText } from '../../setup/i18n'
import {
  buildFixtureIntegrationPolicy,
  FIXTURE_EPISODE_TITLE,
  seedXPathIntegration,
} from '../../setup/integration'
import { routeMedia } from '../../setup/mediaRoute'
import { applyProfile } from '../../setup/profile'

/**
 * A site that plays one episode as several 3-minute videos. In segment mode,
 * turned on in the offset chip's menu, the second video shows the danmaku from
 * 3:00 onwards, whether the page swaps the video or loads a new page, and a
 * later part is lined up with the chip's time. The saved offset is left out.
 * The length of a finished video still counts when the message about it is
 * lost or an ad is active first, and does not count on a reload.
 * An overlap set in the menu comes off every video. Danmaku picked by hand
 * carry on until picked again. Turned off, every video
 * starts over. Asserts the danmaku on screen, and the time and prefix on the
 * chip.
 */

const ORIGIN = 'https://da-test.invalid'
const PAGE_URL = `${ORIGIN}/native/`
const MOUNT_PATTERN = `${ORIGIN}/*`
const SEGMENT_SEC = 180
const COMMENT_AT_SEC = 100

const TURN_ON = uiText('densityPlot.segmentOn')
const TURN_OFF = uiText('densityPlot.segmentOff')
const PREFIX = uiText('densityPlot.segmentPrefix')

// Part n holds the comment "part n", 100 seconds in.
const COMMENTS = [1, 2, 3, 4, 5, 6, 7, 8].map((part) => ({
  p: `${(part - 1) * SEGMENT_SEC + COMMENT_AT_SEC},1,16777215,e2e-${part}`,
  m: `part ${part}`,
}))

async function setUp(
  context: BrowserContext,
  page: Page,
  da: DaClient,
  mode: 'manual' | 'xpath'
) {
  await applyProfile(context, da, {
    extensionOptions: { matchLocalDanmaku: true },
  })
  const episode = await da.episode.addCustom({
    title: FIXTURE_EPISODE_TITLE,
    comments: COMMENTS,
    commentCount: COMMENTS.length,
    schemaVersion: 4,
  })
  await seedXPathIntegration(da, {
    patterns: [MOUNT_PATTERN],
    policy: buildFixtureIntegrationPolicy(),
    mode,
  })
  await da.mount.waitForRegistration(MOUNT_PATTERN, 5_000)
  await page.bringToFront()
  await routeMedia(
    page,
    `${ORIGIN}/media/segment.webm?part=*`,
    'media/segment-3min.webm'
  )
  return { integrationPage: new IntegrationPage(page), episodeId: episode.id }
}

async function openPart(
  context: BrowserContext,
  page: Page,
  da: DaClient,
  part: number,
  swap = 'source'
) {
  const { integrationPage } = await setUp(context, page, da, 'xpath')
  await integrationPage.open(
    `${PAGE_URL}?part=${part}&swap=${swap}`,
    'segmented-episode.html',
    {
      extraFixtures: {
        '/native/?part=*': 'segmented-episode.html',
        '/ad': 'segmented-episode-ad.html',
      },
    }
  )
  await da.mount.waitForMount(undefined, 15_000)
  return integrationPage
}

async function loseFinishedMessages(context: BrowserContext) {
  const [worker] = context.serviceWorkers()
  await worker.evaluate(() => {
    const send = chrome.tabs.sendMessage.bind(chrome.tabs)
    chrome.tabs.sendMessage = async (
      tabId: number,
      message: { method?: string }
    ) => {
      if (message.method !== 'relay:event:segmentVideoFinished') {
        return send(tabId, message)
      }
    }
  })
}

function videoIn(page: Page | FrameLocator) {
  return page.locator('body > video')
}

function seek(page: Page | FrameLocator, seconds: number) {
  return videoIn(page).evaluate((video: HTMLVideoElement, time) => {
    video.currentTime = time
  }, seconds)
}

async function playToEnd(page: Page | FrameLocator, nextPart: number) {
  await seek(page, SEGMENT_SEC - 0.2)
  await expect
    .poll(() =>
      videoIn(page).evaluate(
        (video: HTMLVideoElement) =>
          `${video.src.split('?')[1]} ${video.readyState > 0}`
      )
    )
    .toBe(`part=${nextPart} true`)
}

async function wakePlayer(page: Page) {
  await page.mouse.move(400, 250)
  await page.mouse.move(420, 260)
}

async function chooseInMenu(
  page: Page,
  integrationPage: IntegrationPage,
  name: string
) {
  await wakePlayer(page)
  await integrationPage.offsetChipOptions().click()
  await integrationPage.offsetChipMenu().getByRole('menuitem', { name }).click()
}

async function turnOnSegments(page: Page, integrationPage: IntegrationPage) {
  await chooseInMenu(page, integrationPage, TURN_ON)
  await expect(integrationPage.offsetChipValue()).toHaveText('0:00')
}

async function pullChip(
  page: Page,
  integrationPage: IntegrationPage,
  px: number
) {
  await wakePlayer(page)
  const box = await integrationPage.offsetChipValue().boundingBox()
  if (!box) {
    throw new Error('the chip is not on screen')
  }
  const x = box.x + box.width / 2
  const y = box.y + box.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + px, y, { steps: 10 })
  await page.mouse.up()
}

function shownStart(integrationPage: IntegrationPage) {
  return integrationPage
    .offsetChipValue()
    .innerText()
    .then((text) => {
      const [minutes, seconds] = text.split(':').map(Number)
      return minutes * 60 + seconds
    })
}

async function stepStartTo(
  page: Page,
  integrationPage: IntegrationPage,
  target: number
) {
  const away = target - (await shownStart(integrationPage))
  const direction = away > 0 ? 'ArrowRight' : 'ArrowLeft'
  for (let tens = Math.floor(Math.abs(away) / 10); tens > 0; tens--) {
    await page.keyboard.press(`Shift+${direction}`)
  }
  for (let ones = Math.abs(away) % 10; ones > 0; ones--) {
    await page.keyboard.press(direction)
  }
}

test('danmaku continue into the next video of the episode', async ({
  context,
  page,
  da,
}) => {
  const integrationPage = await openPart(context, page, da, 1)
  await seek(page, COMMENT_AT_SEC)
  await expect(integrationPage.commentElements()).toHaveText(['part 1'])

  await turnOnSegments(page, integrationPage)
  await playToEnd(page, 2)
  await expect(integrationPage.offsetChipValue()).toHaveText('3:00')
  await expect(integrationPage.offsetChipValue()).toBeVisible()
  await seek(page, COMMENT_AT_SEC)
  await expect(integrationPage.commentElements()).toHaveText(['part 2'], {
    timeout: 15_000,
  })
})

test('danmaku are lined up by hand when starting on a later video', async ({
  context,
  page,
  da,
}) => {
  const integrationPage = await openPart(context, page, da, 4)
  await seek(page, COMMENT_AT_SEC)
  await expect(integrationPage.commentElements()).toHaveText(['part 1'])

  await turnOnSegments(page, integrationPage)
  await pullChip(page, integrationPage, 200)
  expect(await shownStart(integrationPage)).toBeGreaterThan(60)
  await stepStartTo(page, integrationPage, 3 * SEGMENT_SEC)
  await expect(integrationPage.offsetChipValue()).toHaveText('9:00')
  await seek(page, COMMENT_AT_SEC)
  await expect(integrationPage.commentElements()).toHaveText(['part 4'])

  await playToEnd(page, 5)
  await seek(page, COMMENT_AT_SEC)
  await expect(integrationPage.commentElements()).toHaveText(['part 5'], {
    timeout: 15_000,
  })
})

test('an overlap set in the menu comes off this video and the next', async ({
  context,
  page,
  da,
}) => {
  const integrationPage = await openPart(context, page, da, 1)
  await turnOnSegments(page, integrationPage)
  await playToEnd(page, 2)
  await expect(integrationPage.offsetChipValue()).toHaveText('3:00')

  await wakePlayer(page)
  await integrationPage.offsetChipOptions().click()
  const more = integrationPage
    .offsetChipMenu()
    .getByRole('menuitem', { name: uiText('densityPlot.segmentOverlapMore') })
  await more.click({ clickCount: 5 })
  await expect(
    integrationPage
      .offsetChipMenu()
      .getByText(uiText('densityPlot.segmentOverlapValue', { seconds: 5 }))
  ).toBeVisible()
  await expect(integrationPage.offsetChipValue()).toHaveText('2:55')

  await playToEnd(page, 3)
  await expect(integrationPage.offsetChipValue()).toHaveText('5:50')
  await seek(page, COMMENT_AT_SEC + 5)
  await expect(integrationPage.commentElements()).toHaveText(['part 3'], {
    timeout: 15_000,
  })
})

test.describe('when each video has its own page', () => {
  // The pause at the end of a video can reach the page after it has gone.
  test.use({ expectedConsoleErrors: ['Receiving end does not exist'] })

  test('segment mode outlasts page loads', async ({ context, page, da }) => {
    const integrationPage = await openPart(context, page, da, 1, 'page')
    await turnOnSegments(page, integrationPage)
    await seek(page, SEGMENT_SEC - 0.9)
    await page.waitForURL('**/?part=2*')
    await expect(integrationPage.offsetChipValue()).toHaveText('3:00', {
      timeout: 15_000,
    })
    await seek(page, COMMENT_AT_SEC)
    await expect(integrationPage.commentElements()).toHaveText(['part 2'])
  })

  test('a page that closes before its end is reported still counts', async ({
    context,
    page,
    da,
  }) => {
    const integrationPage = await openPart(context, page, da, 1, 'page')
    await turnOnSegments(page, integrationPage)
    await loseFinishedMessages(context)
    await seek(page, SEGMENT_SEC - 0.9)
    await page.waitForURL('**/?part=2*')
    await expect(integrationPage.offsetChipValue()).toHaveText('3:00', {
      timeout: 15_000,
    })
    await seek(page, COMMENT_AT_SEC)
    await expect(integrationPage.commentElements()).toHaveText(['part 2'])
  })

  test('a video that loads behind an ad still carries on', async ({
    context,
    page,
    da,
  }) => {
    const integrationPage = await openPart(context, page, da, 1, 'page&ad=1')
    await turnOnSegments(page, integrationPage)
    await seek(page, SEGMENT_SEC - 0.9)
    await page.waitForURL('**/?part=2*')
    await expect
      .poll(() =>
        videoIn(page).evaluate((video: HTMLVideoElement) => video.currentTime)
      )
      .toBeGreaterThan(1)
    await page.evaluate(() => window.dispatchEvent(new Event('ad-over')))
    await expect(integrationPage.offsetChipValue()).toHaveText('3:00', {
      timeout: 15_000,
    })
    await seek(page, COMMENT_AT_SEC)
    await expect(integrationPage.commentElements()).toHaveText(['part 2'])
  })
})

test('reloading the page at the end of a video does not count it', async ({
  context,
  page,
  da,
}) => {
  const integrationPage = await openPart(context, page, da, 1, 'none')
  await turnOnSegments(page, integrationPage)
  await seek(page, SEGMENT_SEC - 0.9)
  await expect
    .poll(() =>
      videoIn(page).evaluate((video: HTMLVideoElement) => video.ended)
    )
    .toBe(true)

  await page.reload()
  await da.mount.waitForMount(undefined, 15_000)
  await seek(page, COMMENT_AT_SEC)
  await expect(integrationPage.commentElements()).toHaveText(['part 1'], {
    timeout: 15_000,
  })
  await expect(integrationPage.offsetChipValue()).toHaveText('0:00')
})

test('the saved offset is left out until segment mode ends', async ({
  context,
  page,
  da,
}) => {
  const integrationPage = await openPart(context, page, da, 1)
  await expect(videoIn(page)).toBeVisible()
  await pullChip(page, integrationPage, 150)
  await expect(integrationPage.offsetChipValue()).toHaveText(/^\+/)
  const offset = await integrationPage.offsetChipValue().innerText()
  await seek(page, COMMENT_AT_SEC)
  await expect(integrationPage.commentElements()).toHaveCount(0)

  await turnOnSegments(page, integrationPage)
  await seek(page, COMMENT_AT_SEC)
  await expect(integrationPage.commentElements()).toHaveText(['part 1'])

  await chooseInMenu(page, integrationPage, TURN_OFF)
  await expect(integrationPage.offsetChipValue()).toHaveText(offset)
  await expect(integrationPage.commentElements()).toHaveCount(0)
})

test('danmaku start over once segments are turned off again', async ({
  context,
  page,
  da,
}) => {
  const integrationPage = await openPart(context, page, da, 1)
  const prefix = integrationPage.offsetChip().getByText(PREFIX)
  await turnOnSegments(page, integrationPage)
  await expect(prefix).toBeVisible()
  await chooseInMenu(page, integrationPage, TURN_OFF)
  await expect(prefix).toBeHidden()
  await playToEnd(page, 2)
  await seek(page, COMMENT_AT_SEC)
  await expect(integrationPage.commentElements()).toHaveText(['part 1'], {
    timeout: 15_000,
  })
})

test('danmaku picked by hand continue after the page swaps its video element', async ({
  context,
  page,
  da,
}) => {
  const { integrationPage, episodeId } = await setUp(
    context,
    page,
    da,
    'manual'
  )
  await integrationPage.open(
    `${PAGE_URL}?part=1&swap=element`,
    'segmented-episode.html'
  )
  await expect(videoIn(page)).toBeVisible()
  await da.mount.mountCustom(episodeId)
  await turnOnSegments(page, integrationPage)
  await playToEnd(page, 2)
  await seek(page, COMMENT_AT_SEC)
  await expect(integrationPage.commentElements()).toHaveText(['part 2'])

  await da.mount.mountCustom(episodeId)
  await expect(integrationPage.commentElements()).toHaveText(['part 1'])
  await playToEnd(page, 3)
  await seek(page, COMMENT_AT_SEC)
  await expect(integrationPage.commentElements()).toHaveText(['part 2'])
})

test('danmaku picked by hand continue after the player iframe reloads', async ({
  context,
  page,
  da,
}) => {
  const { integrationPage, episodeId } = await setUp(
    context,
    page,
    da,
    'manual'
  )
  await integrationPage.open(PAGE_URL, 'segmented-iframe-host.html', {
    extraFixtures: { '/player?part=*': 'segmented-episode.html' },
  })
  await integrationPage.useIframeVideo('[data-testid="da-iframe"]')
  const player = page.frameLocator('[data-testid="da-iframe"]')
  await expect(videoIn(player)).toBeVisible()
  await da.mount.mountCustom(episodeId)
  await seek(player, COMMENT_AT_SEC)
  await expect(integrationPage.commentElements()).toHaveText(['part 1'])

  await turnOnSegments(page, integrationPage)
  await playToEnd(player, 2)
  await seek(player, COMMENT_AT_SEC)
  await expect(integrationPage.commentElements()).toHaveText(['part 2'])
})
