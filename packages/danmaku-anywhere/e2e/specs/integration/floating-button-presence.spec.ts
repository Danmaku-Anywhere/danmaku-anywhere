import { IntegrationPage } from '../../pom/IntegrationPage'
import { expect, test } from '../../setup/fixtures'
import { seedFixtureIntegration } from '../../setup/integration'

/**
 * The floating button stays reachable on pages that work against it. On a
 * single-page site it leaves when the page navigates to a URL the site config
 * does not cover and comes back when the page returns to one it does. After
 * fading for idleness it comes back on mouse movement even when the page stops
 * mousemove from bubbling. Asserts the button's visibility.
 */

const ORIGIN = 'https://da-test.invalid'
const WATCH_URL = `${ORIGIN}/watch/1`

test('follows in-page navigation in and out of the site config', async ({
  context,
  page,
  da,
}) => {
  await seedFixtureIntegration(context, da, [`${ORIGIN}/watch/*`])

  const integrationPage = new IntegrationPage(page)
  await page.bringToFront()
  await integrationPage.open(WATCH_URL, 'native-video.html')
  await expect(integrationPage.floatingButton()).toBeVisible({
    timeout: 10_000,
  })

  await page.evaluate(() => {
    window.history.pushState(null, '', '/browse')
  })
  await expect(
    integrationPage.floatingButton({ includeInert: true })
  ).toHaveCount(0)

  await page.evaluate(() => {
    window.history.pushState(null, '', '/watch/2')
  })
  await expect(integrationPage.floatingButton()).toBeVisible()
})

test('wakes from idle when the page stops mousemove from bubbling', async ({
  context,
  page,
  da,
}) => {
  await seedFixtureIntegration(context, da, [`${ORIGIN}/watch/*`])

  const integrationPage = new IntegrationPage(page)
  await page.bringToFront()
  await integrationPage.open(WATCH_URL, 'native-video.html')
  const button = integrationPage.floatingButton({ includeInert: true })
  await expect(button).toBeVisible({ timeout: 10_000 })

  await page.mouse.move(400, 300)
  await expect(button).toBeHidden({ timeout: 10_000 })

  await page.evaluate(() => {
    document.addEventListener('mousemove', (event) => {
      event.stopPropagation()
    })
  })
  await page.mouse.move(420, 320)
  await expect(button).toBeVisible()
})
