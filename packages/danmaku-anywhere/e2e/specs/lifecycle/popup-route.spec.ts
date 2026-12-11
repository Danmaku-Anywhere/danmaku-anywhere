import { Popup } from '../../pom/Popup'
import { SearchPage } from '../../pom/SearchPage'
import { expect, test } from '../../setup/fixtures'
import { uiText } from '../../setup/i18n'

/**
 * Verifies popup route persistence: the active hash is written to
 * chrome.storage.session on navigation, restored on the next popup open
 * within the same session unless the popup was closed for longer than the
 * idle limit, and cleared when the stored path no longer matches a known
 * route (popup falls back to /mount and stores that instead). Restoration rebuilds
 * the URL hierarchy so back walks through ancestor routes. A page that needs
 * state the closed popup lost (season details, the config editor) reopens on
 * its parent, opening such a page without that state redirects to the parent,
 * and a popup opened at an explicit route stays there.
 */

const ROUTE_KEY = 'popup:lastRoute'

function lastRoute(path: string, idleMs = 0) {
  return { path, lastSeenAt: Date.now() - idleMs }
}

async function openPopup(page: import('@playwright/test').Page, id: string) {
  await page.goto(`chrome-extension://${id}/pages/popup.html`)
  await page.locator('#root').waitFor({ state: 'visible' })
}

test('reopened popup lands on the last-visited route within the session', async ({
  context,
  page,
  extensionId,
  da,
}) => {
  await openPopup(page, extensionId)
  await expect(page).toHaveURL(/#\/mount$/)

  await page.evaluate(() => {
    window.location.hash = '#/styles'
  })
  await expect(page).toHaveURL(/#\/styles$/)
  await expect
    .poll(() => da.storage.get('session', ROUTE_KEY))
    .toMatchObject({ path: '/styles' })

  await openPopup(page, extensionId)
  await expect(page).toHaveURL(/#\/styles$/)

  await page.goBack()
  await expect(page).toHaveURL(/#\/mount$/)
})

test('reopened popup starts over after being closed past the idle limit', async ({
  page,
  extensionId,
  da,
}) => {
  await da.storage.setRaw(
    'session',
    ROUTE_KEY,
    lastRoute('/styles', 3 * 60 * 1000)
  )

  await openPopup(page, extensionId)
  await expect(page).toHaveURL(/#\/mount$/)
  await expect
    .poll(() => da.storage.get('session', ROUTE_KEY))
    .toMatchObject({ path: '/mount' })
})

test('reopened popup at a nested route rebuilds back stack to ancestors', async ({
  context,
  page,
  extensionId,
  da,
}) => {
  await da.storage.setRaw(
    'session',
    ROUTE_KEY,
    lastRoute('/config/integration-policy')
  )

  await openPopup(page, extensionId)
  await expect(page).toHaveURL(/#\/config\/integration-policy$/)

  await page.goBack()
  await expect(page).toHaveURL(/#\/config$/)

  await page.goBack()
  await expect(page).toHaveURL(/#\/mount$/)
})

test('reopened popup on a season page lands on search', async ({
  page,
  extensionId,
  da,
}) => {
  await da.storage.setRaw('session', ROUTE_KEY, lastRoute('/search/season'))

  await openPopup(page, extensionId)
  await expect
    .poll(() => da.storage.get('session', ROUTE_KEY))
    .toMatchObject({ path: '/search' })
  await expect(page).toHaveURL(/#\/search$/)
  await expect(new SearchPage(page).input).toBeVisible()
})

test('reopened popup in the config editor lands on the config list', async ({
  page,
  extensionId,
  da,
}) => {
  await da.storage.setRaw('session', ROUTE_KEY, lastRoute('/config/edit'))

  await openPopup(page, extensionId)
  await expect
    .poll(() => da.storage.get('session', ROUTE_KEY))
    .toMatchObject({ path: '/config' })
  await expect(page).toHaveURL(/#\/config$/)
  await expect(
    page.getByRole('button', { name: uiText('common.add') })
  ).toBeVisible()
})

test('a season page opened without its season redirects to search', async ({
  page,
  extensionId,
}) => {
  await Popup.open(page, extensionId, '/search/season', { detached: true })

  await expect(page).toHaveURL(/#\/search$/)
  await expect(new SearchPage(page).input).toBeVisible()
})

test('an explicit route wins over the restored one', async ({
  page,
  extensionId,
  da,
}) => {
  await da.storage.setRaw('session', ROUTE_KEY, lastRoute('/styles'))

  await Popup.open(page, extensionId, '/config')

  const addButton = page.getByRole('button', { name: uiText('common.add') })
  await expect(addButton).toBeVisible()
  // Restoring is async after load and leaves no trace when skipped, so give
  // it time to run before checking that the page did not move.
  await page.waitForTimeout(1_000)
  await expect(page).toHaveURL(/#\/config$/)
  await expect(addButton).toBeVisible()
})

test('invalid stored route is replaced and popup falls back to /mount', async ({
  context,
  page,
  extensionId,
  da,
}) => {
  await da.storage.setRaw(
    'session',
    ROUTE_KEY,
    lastRoute('/this/does/not/exist')
  )

  await openPopup(page, extensionId)
  await expect(page).toHaveURL(/#\/mount$/)
  await expect
    .poll(() => da.storage.get('session', ROUTE_KEY))
    .toMatchObject({ path: '/mount' })
})
