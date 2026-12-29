import type { Page } from '@playwright/test'
import { IntegrationPage } from '../../pom/IntegrationPage'
import { expect, test } from '../../setup/fixtures'
import { seedFixtureIntegration } from '../../setup/integration'

/**
 * The floating button set to hide at the screen edge. It rests as a slim tab,
 * comes out as a round button under the pointer, opens the window beside it on
 * a click, and settles at the nearer side when dragged, where it is found again
 * after a reload. A finger, Enter, Space and the arrow keys work it as well, a
 * right click or a long press opens its menu, and with reduced motion it
 * changes at once. Asserts the drawn shape, the place of the button and the
 * window on screen, and what the page underneath receives.
 */

const ORIGIN = 'https://da-test.invalid'
const NATIVE_URL = `${ORIGIN}/native/`
const VIEWPORT = { width: 1280, height: 900 }

const TAB = { width: 8, height: 48 }
const ROUND = { width: 40, height: 40 }
const INSET = 7

test.use({ viewport: VIEWPORT })

type Seed = Parameters<typeof seedFixtureIntegration>

async function openPage(
  page: Page,
  context: Seed[0],
  da: Seed[1],
  floatingButton: 'edge' | 'floating' = 'edge'
): Promise<IntegrationPage> {
  await seedFixtureIntegration(context, da, [`${ORIGIN}/*`], { floatingButton })
  await page.setViewportSize(VIEWPORT)
  const integrationPage = new IntegrationPage(page)
  await page.bringToFront()
  await integrationPage.open(NATIVE_URL, 'native-video.html')
  await expect(integrationPage.floatingButton()).toBeVisible({
    timeout: 10_000,
  })
  return integrationPage
}

function getFace(integrationPage: IntegrationPage) {
  return integrationPage.edgeButtonFace().evaluate((element) => {
    const { left, right, top, width, height } = element.getBoundingClientRect()
    const round = (value: number) => Math.round(value * 10) / 10
    return {
      left: round(left),
      right: round(window.innerWidth - right),
      middle: round(top + height / 2),
      width: round(width),
      height: round(height),
    }
  })
}

async function expectFace(
  integrationPage: IntegrationPage,
  shape: Record<string, number>
): Promise<void> {
  await expect.poll(() => getFace(integrationPage)).toMatchObject(shape)
}

// The window grows upwards as its content loads, so its top is left out.
async function getWindow(integrationPage: IntegrationPage) {
  const box = await integrationPage.controllerWindow().boundingBox()
  if (!box) {
    return null
  }
  return {
    left: Math.round(box.x),
    right: Math.round(VIEWPORT.width - box.x - box.width),
    bottom: Math.round(box.y + box.height),
  }
}

async function emulateTouchScreen(page: Page): Promise<void> {
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true })
}

async function tabToButton(
  page: Page,
  integrationPage: IntegrationPage
): Promise<void> {
  const button = integrationPage.floatingButton({ includeInert: true })
  await expect(async () => {
    await page.keyboard.press('Tab')
    await expect(button).toBeFocused({ timeout: 100 })
  }).toPass()
}

async function expectWindowBeside(
  integrationPage: IntegrationPage,
  side: 'left' | 'right'
): Promise<void> {
  await expect(integrationPage.controllerWindow()).toBeVisible()
  const { middle } = await getFace(integrationPage)
  await expect
    .poll(() => getWindow(integrationPage))
    .toMatchObject({
      [side]: 56,
      bottom: Math.round(middle + ROUND.height / 2),
    })
}

test('rests as a tab, comes out on hover and goes back', async ({
  context,
  page,
  da,
}) => {
  const integrationPage = await openPage(page, context, da)
  await expectFace(integrationPage, { ...TAB, left: 0 })

  await integrationPage.floatingButton().hover()
  await expectFace(integrationPage, { ...ROUND, left: INSET })
  await expect(integrationPage.controllerWindow()).toBeHidden()

  await page.mouse.move(600, 400)
  await expectFace(integrationPage, { ...TAB, left: 0 })
})

test('a click on the resting tab opens the window beside it', async ({
  context,
  page,
  da,
}) => {
  const integrationPage = await openPage(page, context, da)
  const { middle } = await getFace(integrationPage)

  // The last pixels of the hit area, outside of the drawn tab.
  await page.mouse.click(15, middle)
  await expectFace(integrationPage, { ...ROUND, left: INSET })
  await expectWindowBeside(integrationPage, 'left')

  await integrationPage.floatingButton().click()
  await expect(integrationPage.controllerWindow()).toBeHidden()
  await page.mouse.move(600, 400)
  await expectFace(integrationPage, { ...TAB, left: 0 })
})

test('squeezes while pressed and springs back', async ({
  context,
  page,
  da,
}) => {
  const integrationPage = await openPage(page, context, da)
  await integrationPage.floatingButton().hover()
  await expectFace(integrationPage, { ...ROUND, left: INSET })

  await page.mouse.down()
  await expectFace(integrationPage, { width: 34.4, height: 34.4 })
  await page.mouse.up()
  await expectFace(integrationPage, { ...ROUND, left: INSET })
  await expect(integrationPage.controllerWindow()).toBeVisible()
})

test('the page gets the clicks next to the resting tab', async ({
  context,
  page,
  da,
}) => {
  const integrationPage = await openPage(page, context, da)
  const { middle } = await getFace(integrationPage)
  await page.evaluate(() => {
    document.documentElement.style.minHeight = '100vh'
    document.addEventListener('click', (event) => {
      const target = event.target as HTMLElement
      document.title = `${target.id || target.tagName} ${event.clientX}`
    })
  })

  await page.mouse.click(18, middle)
  await expect(page).toHaveTitle(/^(HTML|BODY) 18$/)
  await expect(integrationPage.controllerWindow()).toBeHidden()
})

test('dragged across, it settles on the other side and stays there', async ({
  context,
  page,
  da,
}) => {
  const integrationPage = await openPage(page, context, da)

  await integrationPage.dragFloatingButton({ x: 900, y: 700 })
  await expectFace(integrationPage, { ...TAB, right: 0, middle: 700 })
  await expect(integrationPage.controllerWindow()).toBeHidden()

  await page.reload()
  await expectFace(integrationPage, { ...TAB, right: 0, middle: 700 })

  await integrationPage.floatingButton().click()
  await expectWindowBeside(integrationPage, 'right')
})

test('a link of the page under the tab does not get in the way of a drag', async ({
  context,
  page,
  da,
}) => {
  const integrationPage = await openPage(page, context, da)
  await page.evaluate(() => {
    const link = document.createElement('a')
    link.href = '#under-the-button'
    link.style.cssText = 'position: fixed; inset: 0 auto 0 0; width: 300px'
    document.body.append(link)
  })

  await integrationPage.dragFloatingButton({ x: 900, y: 700 })
  await expectFace(integrationPage, { ...TAB, right: 0, middle: 700 })
})

test('turns back into the tab after a drop under a mouse that keeps still', async ({
  context,
  page,
  da,
}) => {
  const integrationPage = await openPage(page, context, da)
  await integrationPage.floatingButton().hover()
  await expectFace(integrationPage, { ...ROUND, left: INSET })

  // Firefox does not tell a button that moved away from a still pointer that
  // the pointer has left it.
  await page.evaluate(() => {
    window.addEventListener(
      'pointerout',
      (event) => event.stopImmediatePropagation(),
      true
    )
  })
  await integrationPage.dragFloatingButton({ x: 900, y: 700 })
  await expectFace(integrationPage, { ...TAB, right: 0, middle: 700 })
})

test('the open window stays where it is while the button is dragged', async ({
  context,
  page,
  da,
}) => {
  const integrationPage = await openPage(page, context, da)
  await integrationPage.floatingButton().click()
  await expectWindowBeside(integrationPage, 'left')
  const before = await getWindow(integrationPage)

  await integrationPage.dragFloatingButton({ x: 1200, y: 200 })
  await expectFace(integrationPage, { ...ROUND, right: INSET, middle: 200 })
  expect(await getWindow(integrationPage)).toEqual(before)
})

test('grabbed again in flight, it still ends up at rest', async ({
  context,
  page,
  da,
}) => {
  const integrationPage = await openPage(page, context, da)

  await integrationPage.dragFloatingButton({ x: 700, y: 300 })
  await page.mouse.down()
  await page.mouse.move(690, 320)
  await page.mouse.move(500, 420, { steps: 4 })
  await page.mouse.up()

  await expectFace(integrationPage, { ...TAB, left: 0, middle: 420 })
  expect(
    await integrationPage
      .floatingButton()
      .evaluate((element) => element.style.transform)
  ).toBe('')
})

test('stays under the pointer when the viewport changes during a drag', async ({
  context,
  page,
  da,
}) => {
  const integrationPage = await openPage(page, context, da)
  await integrationPage.floatingButton().hover()
  await expectFace(integrationPage, { ...ROUND, left: INSET })
  const { middle } = await getFace(integrationPage)

  await page.mouse.move(INSET + ROUND.width / 2, middle)
  await page.mouse.down()
  await page.mouse.move(600, 300, { steps: 8 })
  await page.setViewportSize({ width: 800, height: 500 })
  await page.mouse.move(610, 310)
  await expectFace(integrationPage, { left: 588, middle: 310 })

  await page.mouse.up()
  await expectFace(integrationPage, { ...TAB, right: 0, middle: 310 })
})

test('a right click opens the menu, which keeps the button out', async ({
  context,
  page,
  da,
}) => {
  const integrationPage = await openPage(page, context, da)
  const button = integrationPage.floatingButton()

  await button.click({ button: 'right' })
  await expect(integrationPage.floatingButtonMenu()).toBeVisible()
  await expectFace(integrationPage, { ...ROUND, left: INSET })

  await page.mouse.move(600, 400)
  // Staying out past the idle time is the behavior under test.
  await page.waitForTimeout(4_000)
  await expect(integrationPage.floatingButtonMenu()).toBeVisible()
  await expect(button).toHaveCSS('opacity', '1')
  await expectFace(integrationPage, { ...ROUND, left: INSET })
  await expect(integrationPage.controllerWindow()).toBeHidden()

  await page.mouse.click(600, 400)
  await expect(integrationPage.floatingButtonMenu()).toBeHidden()
  await expectFace(integrationPage, { ...TAB, left: 0 })
})

test('a finger opens, closes and drags it', async ({ context, page, da }) => {
  const integrationPage = await openPage(page, context, da)
  await emulateTouchScreen(page)
  const { middle } = await getFace(integrationPage)

  // The last pixels of the hit area, which is wider without a mouse.
  const nearTab = { x: 27, y: middle }
  await integrationPage.touchDrag(nearTab, nearTab, 0)
  await expectWindowBeside(integrationPage, 'left')
  await expectFace(integrationPage, { ...ROUND, left: INSET })

  await integrationPage.touchTap(integrationPage.floatingButton())
  await expect(integrationPage.controllerWindow()).toBeHidden()
  await expectFace(integrationPage, { ...TAB, left: 0 })

  await integrationPage.touchDrag({ x: 4, y: middle }, { x: 900, y: 500 })
  await expectFace(integrationPage, { ...TAB, right: 0, middle: 500 })
  await expect(integrationPage.controllerWindow()).toBeHidden()
})

test('a long press opens the menu and not the window', async ({
  context,
  page,
  da,
}) => {
  const integrationPage = await openPage(page, context, da)
  await emulateTouchScreen(page)
  const button = integrationPage.floatingButton()

  await integrationPage.touchLongPress(button)
  await expect(integrationPage.floatingButtonMenu()).toBeVisible()
  await expectFace(integrationPage, { ...ROUND, left: INSET })
  await expect(button).toHaveAttribute('aria-expanded', 'false')
  await expect(integrationPage.controllerWindow()).toBeHidden()

  await integrationPage.touchTap(button)
  await expect(integrationPage.floatingButtonMenu()).toBeHidden()
  await expect(integrationPage.controllerWindow()).toBeVisible()
})

test('Enter, Space and the arrow keys work it', async ({
  context,
  page,
  da,
}) => {
  const integrationPage = await openPage(page, context, da)
  await page.evaluate(() => {
    document.addEventListener('keydown', (event) => {
      if (event.key !== 'Tab') {
        document.title = `page got ${event.key}`
      }
    })
  })
  const title = await page.title()

  const button = integrationPage.floatingButton()
  await tabToButton(page, integrationPage)
  await expectFace(integrationPage, { ...ROUND, left: INSET })
  const face = integrationPage.edgeButtonFace()
  await expect(face).toHaveCSS('outline-style', 'solid')
  await expect(face).toHaveCSS('box-shadow', /0px 0px 0px 2px/)
  const { middle } = await getFace(integrationPage)

  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('ArrowUp')
  await expectFace(integrationPage, { right: INSET, middle: middle - 20 })

  await page.keyboard.press('Enter')
  await expectWindowBeside(integrationPage, 'right')
  await expect(button).toHaveAttribute('aria-expanded', 'true')
  await page.keyboard.press('Space')
  await expect(integrationPage.controllerWindow()).toBeHidden()
  await expect(button).toHaveAttribute('aria-expanded', 'false')
  await expect(page).toHaveTitle(title)

  await page.reload()
  await expectFace(integrationPage, {
    ...TAB,
    right: 0,
    middle: middle - 20,
  })
})

for (const style of ['edge', 'floating'] as const) {
  test(`Space after using the mouse is left to the page (${style})`, async ({
    context,
    page,
    da,
  }) => {
    const integrationPage = await openPage(page, context, da, style)
    const button = integrationPage.floatingButton()
    await page.evaluate(() => {
      document.addEventListener('keydown', (event) => {
        document.title = `page got ${event.code}`
      })
    })

    async function openAndClose() {
      await button.click()
      await expect(integrationPage.controllerWindow()).toBeVisible()
      await button.click()
      await expect(integrationPage.controllerWindow()).toBeHidden()
    }

    async function expectSpaceReachesPage() {
      await page.keyboard.press('Space')
      await expect(page).toHaveTitle('page got Space')
      await expect(integrationPage.controllerWindow()).toBeHidden()
    }

    await openAndClose()
    await integrationPage.dragFloatingButton({ x: 300, y: 800 })
    await expectSpaceReachesPage()

    await tabToButton(page, integrationPage)
    await openAndClose()
    await expectSpaceReachesPage()
  })
}

test('Enter opens and closes the window in the floating style', async ({
  context,
  page,
  da,
}) => {
  const integrationPage = await openPage(page, context, da, 'floating')
  const button = integrationPage.floatingButton()

  await tabToButton(page, integrationPage)
  await page.keyboard.press('Enter')
  await expect(integrationPage.controllerWindow()).toBeVisible()
  await expect(button).toHaveAttribute('aria-expanded', 'true')
  await page.keyboard.press('Enter')
  await expect(integrationPage.controllerWindow()).toBeHidden()
  await expect(button).toHaveAttribute('aria-expanded', 'false')
})

test('fades when idle, but not while the keyboard is on it', async ({
  context,
  page,
  da,
}) => {
  const integrationPage = await openPage(page, context, da)
  const button = integrationPage.floatingButton({ includeInert: true })

  await page.mouse.move(600, 400)
  await expect(button).toHaveCSS('opacity', '0', { timeout: 6_000 })
  await page.mouse.move(620, 420)
  await expect(button).toHaveCSS('opacity', '1')

  await expect(button).toHaveCSS('opacity', '0', { timeout: 6_000 })
  await tabToButton(page, integrationPage)
  await expect(button).toHaveCSS('opacity', '1')
  // Staying visible past the idle time is the behavior under test.
  await page.waitForTimeout(4_000)
  await expect(button).toHaveCSS('opacity', '1')
})

test('changes at once with reduced motion', async ({ context, page, da }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const integrationPage = await openPage(page, context, da)
  const { middle } = await getFace(integrationPage)

  await page.mouse.move(4, middle)
  await expect(integrationPage.floatingButton()).not.toHaveAttribute(
    'data-rest'
  )
  expect(await getFace(integrationPage)).toMatchObject({
    ...ROUND,
    left: INSET,
  })

  await page.mouse.down()
  await page.mouse.move(900, 300, { steps: 8 })
  await page.mouse.up()
  await expect(integrationPage.floatingButton()).toHaveAttribute(
    'data-side',
    'right'
  )
  expect(await getFace(integrationPage)).toMatchObject({ middle: 300 })
  const moving = await integrationPage
    .edgeButtonFace()
    .evaluate(
      (face) =>
        [face, face.parentElement].flatMap(
          (part) => part?.getAnimations() ?? []
        ).length
    )
  expect(moving).toBe(0)
})
