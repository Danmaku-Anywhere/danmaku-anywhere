import { IntegrationPage } from '../../pom/IntegrationPage'
import { expect, test } from '../../setup/fixtures'
import { seedFixtureIntegration } from '../../setup/integration'

/**
 * The in-page controller stays usable on awkward screens. The window fits a
 * short viewport, also when danmaku mounts and makes it taller, and returns to
 * its place once there is room again. It follows the pointer when dragged, also
 * after the viewport or the button it opens from has changed. Without a button
 * it opens near the bottom-left corner. The button hides while an iframe is
 * fullscreen, where it could not take clicks, comes back on exit, and shows no
 * tooltip on hover. Asserts the window's on-screen box, the button's presence
 * and the absence of a tooltip.
 */

const ORIGIN = 'https://da-test.invalid'
const NATIVE_URL = `${ORIGIN}/native/`
const IFRAME_URL = `${ORIGIN}/iframe/`
const MOUNT_PATTERN = `${ORIGIN}/*`

test('the window fits a short viewport', async ({ context, page, da }) => {
  await seedFixtureIntegration(context, da, [MOUNT_PATTERN])
  await page.setViewportSize({ width: 1280, height: 580 })

  const integrationPage = new IntegrationPage(page)
  await page.bringToFront()
  await integrationPage.open(NATIVE_URL, 'native-video.html')
  await expect(integrationPage.floatingButton()).toBeVisible({
    timeout: 10_000,
  })

  await page.keyboard.press('Alt+K')
  const window = integrationPage.controllerWindow()
  await expect(window).toBeVisible()

  const box = await window.boundingBox()
  expect(box).not.toBeNull()
  if (box) {
    expect(box.y).toBeGreaterThanOrEqual(0)
    expect(box.y + box.height).toBeLessThanOrEqual(580)
  }
})

for (const style of ['floating', 'edge'] as const) {
  test(`the window grows and moves within the viewport (${style})`, async ({
    context,
    page,
    da,
  }) => {
    const { episodeId } = await seedFixtureIntegration(
      context,
      da,
      [MOUNT_PATTERN],
      { floatingButton: style, matchLocalDanmaku: false }
    )
    await page.setViewportSize({ width: 1280, height: 700 })

    const integrationPage = new IntegrationPage(page)
    await page.bringToFront()
    await integrationPage.open(NATIVE_URL, 'native-video.html')
    await integrationPage.floatingButton().click({ timeout: 10_000 })
    const window = integrationPage.controllerWindow()
    await expect(window).toBeVisible()
    const unmounted = await window.boundingBox()

    await da.mount.mountCustom(episodeId)
    await expect
      .poll(async () => (await window.boundingBox())?.height)
      .toBe((unmounted?.height ?? 0) + 48)
    const mounted = await window.boundingBox()
    expect(mounted?.y).toBe(8)

    await integrationPage.unmountFromControllerWindow()
    await expect.poll(() => window.boundingBox()).toEqual(unmounted)

    await da.mount.mountCustom(episodeId)
    await expect.poll(() => window.boundingBox()).toEqual(mounted)

    await page.setViewportSize({ width: 1280, height: 1000 })
    await integrationPage.dragControllerWindow({ x: 300, y: 100 })
    await expect
      .poll(() => window.boundingBox())
      .toMatchObject({ x: (mounted?.x ?? 0) + 300, y: 108 })
  })
}

test('the window returns to where it was dragged', async ({
  context,
  page,
  da,
}) => {
  const { episodeId } = await seedFixtureIntegration(
    context,
    da,
    [MOUNT_PATTERN],
    { matchLocalDanmaku: false }
  )
  await page.setViewportSize({ width: 1280, height: 900 })

  const integrationPage = new IntegrationPage(page)
  await page.bringToFront()
  await integrationPage.open(NATIVE_URL, 'native-video.html')
  await integrationPage.floatingButton().click({ timeout: 10_000 })
  const window = integrationPage.controllerWindow()
  await expect(window).toBeVisible()
  const opened = await window.boundingBox()

  await integrationPage.dragControllerWindow({ x: 300, y: -80 })
  await expect
    .poll(() => window.boundingBox())
    .toMatchObject({ x: (opened?.x ?? 0) + 300, y: (opened?.y ?? 0) - 80 })
  const dragged = await window.boundingBox()

  await page.setViewportSize({ width: 1280, height: 500 })
  await expect.poll(async () => (await window.boundingBox())?.y).toBe(8)
  for (let height = 520; height <= 900; height += 20) {
    await page.setViewportSize({ width: 1280, height })
  }
  await expect.poll(() => window.boundingBox()).toEqual(dragged)

  await integrationPage.dragControllerWindow({ x: 50, y: 40 })
  const draggedAgain = {
    ...dragged,
    x: (dragged?.x ?? 0) + 50,
    y: (dragged?.y ?? 0) + 40,
  }
  await expect.poll(() => window.boundingBox()).toEqual(draggedAgain)

  await integrationPage.dragControllerWindow({ x: 0, y: -400 })
  await expect
    .poll(() => window.boundingBox())
    .toEqual({ ...draggedAgain, y: 8 })
  const top = await window.boundingBox()

  await da.mount.mountCustom(episodeId)
  await expect
    .poll(() => window.boundingBox())
    .toEqual({ ...top, height: (top?.height ?? 0) + 48 })
  await integrationPage.unmountFromControllerWindow()
  await expect.poll(() => window.boundingBox()).toEqual(top)
})

test('the window follows the pointer after the button has moved', async ({
  context,
  page,
  da,
}) => {
  await seedFixtureIntegration(context, da, [MOUNT_PATTERN])
  await page.setViewportSize({ width: 1280, height: 900 })

  const integrationPage = new IntegrationPage(page)
  await page.bringToFront()
  await integrationPage.open(NATIVE_URL, 'native-video.html')
  await da.mount.waitForMount(undefined, 15_000)

  await integrationPage.dragFloatingButton({ x: 40, y: 60 })
  await integrationPage.floatingButton().click()
  await expect(integrationPage.controllerWindow()).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(integrationPage.controllerWindow()).toBeHidden()

  await integrationPage.dragFloatingButton({ x: 40, y: 450 })
  await integrationPage.floatingButton().click()
  const window = integrationPage.controllerWindow()
  await expect.poll(() => window.boundingBox()).toMatchObject({ y: 8 })
  const opened = await window.boundingBox()

  await integrationPage.dragControllerWindow({ x: 300, y: 100 })
  await expect
    .poll(() => window.boundingBox())
    .toMatchObject({ x: (opened?.x ?? 0) + 300, y: 108 })
})

test('without the floating button the window opens near the bottom-left', async ({
  context,
  page,
  da,
}) => {
  await seedFixtureIntegration(context, da, [MOUNT_PATTERN], {
    floatingButton: 'off',
  })
  await page.setViewportSize({ width: 1280, height: 900 })

  const integrationPage = new IntegrationPage(page)
  await page.bringToFront()
  await integrationPage.open(NATIVE_URL, 'native-video.html')
  await da.mount.waitForMount(undefined, 15_000)

  await page.keyboard.press('Alt+K')
  const window = integrationPage.controllerWindow()
  await expect(window).toBeVisible()

  const box = await window.boundingBox()
  expect(box).not.toBeNull()
  if (box) {
    expect(box.x).toBeGreaterThanOrEqual(16)
    expect(box.y + box.height).toBeGreaterThan(900 - 100)
    expect(box.y + box.height).toBeLessThanOrEqual(900)
  }
})

test('iframe fullscreen hides the floating button', async ({
  context,
  page,
  da,
}) => {
  await seedFixtureIntegration(context, da, [MOUNT_PATTERN])

  const integrationPage = new IntegrationPage(page)
  await page.bringToFront()
  await integrationPage.open(IFRAME_URL, 'iframe-host.html', {
    extraFixtures: { 'iframe-inner.html': 'iframe-inner.html' },
  })
  await integrationPage.useIframeVideo('iframe[data-testid="da-iframe"]')
  await da.mount.waitForMount(undefined, 15_000)
  await expect(integrationPage.floatingButton()).toBeVisible()

  await integrationPage.enterIframeFullscreen()
  await expect(
    integrationPage.floatingButton({ includeInert: true })
  ).toHaveCount(0)

  await page.evaluate(() => document.exitFullscreen())
  await expect(integrationPage.floatingButton()).toBeVisible()
})

test('hovering the floating button shows no tooltip', async ({
  context,
  page,
  da,
}) => {
  await seedFixtureIntegration(context, da, [MOUNT_PATTERN])

  const integrationPage = new IntegrationPage(page)
  await page.bringToFront()
  await integrationPage.open(NATIVE_URL, 'native-video.html')
  const button = integrationPage.floatingButton()
  await expect(button).toBeVisible({ timeout: 10_000 })

  await button.hover()
  await page.waitForTimeout(1_500)
  // The button fades out a few seconds after the pointer goes still, and a
  // retrying count would wait for that and pass once the tooltip went with it.
  await expect(button).toBeVisible()
  expect(await integrationPage.tooltipBubble().count()).toBe(0)
})
