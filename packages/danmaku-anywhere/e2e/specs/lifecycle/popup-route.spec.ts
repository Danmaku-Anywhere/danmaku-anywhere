import {
  exampleSourceFixtures,
  mockExampleSource,
} from '../../network/exampleSource'
import { MountPage } from '../../pom/MountPage'
import { Popup } from '../../pom/Popup'
import { SearchPage } from '../../pom/SearchPage'
import { makeExampleEpisode, makeExampleSeason } from '../../setup/exampleSeed'
import { expect, test } from '../../setup/fixtures'
import { uiText } from '../../setup/i18n'
import { applyProfile } from '../../setup/profile'

/**
 * A popup reopened within the idle limit of closing returns to its last route
 * with its back stack, search keyword and results, scroll offset, open season
 * page and library filter. Past the limit it starts over on /mount. Unknown
 * routes fall back to /mount and an explicit route in the URL always wins.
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

test('a popup kept open past the idle limit is restored when reopened right after closing', async ({
  page,
  extensionId,
  da,
}) => {
  await page.clock.install({ time: Date.now() - 3 * 60 * 1000 })
  await openPopup(page, extensionId)
  await page.evaluate(() => {
    window.location.hash = '#/styles'
  })
  await expect
    .poll(() => da.storage.get('session', ROUTE_KEY))
    .toMatchObject({ path: '/styles' })

  await page.clock.setSystemTime(Date.now())
  await openPopup(page, extensionId)
  await expect(page).toHaveURL(/#\/styles$/)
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

test('reopened popup on a season page comes back to that season and its search', async ({
  context,
  page,
  extensionId,
  da,
}) => {
  await applyProfile(context, da, {
    providers: { example: { enabled: true } },
    network: [mockExampleSource()],
  })

  const popup = await Popup.open(page, extensionId)
  await popup.search.submit('harbor')
  await popup.search.openFirstResult('example')
  await expect(popup.seasonDetails.episode('example')).toBeVisible()

  await openPopup(page, extensionId)
  await expect(page).toHaveURL(/#\/search\/season\?id=\d+$/)
  await expect(popup.seasonDetails.episode('example')).toBeVisible()

  await page.goBack()
  await expect(page).toHaveURL(/#\/search$/)
  await expect(popup.search.input).toHaveValue('harbor')
  await expect(popup.search.seasonCard('example')).toBeVisible()
})

test('the search results keep their scroll offset across a season page and a reopen', async ({
  context,
  page,
  extensionId,
  da,
}) => {
  const shows = Array.from({ length: 30 }, (_, i) => ({
    id: `show-${i + 1}`,
    title: `Harbor ${i + 1} Story`,
    type: 'Animation',
    imageUrl: 'https://images.example.invalid/show.jpg',
    episodeCount: 12,
    year: 2023,
  }))
  await applyProfile(context, da, {
    providers: { example: { enabled: true } },
    network: [mockExampleSource(exampleSourceFixtures({ search: { shows } }))],
  })
  await page.setViewportSize({ width: 500, height: 600 })

  const popup = await Popup.open(page, extensionId)
  await popup.search.submit('harbor')
  const card = (title: string) =>
    popup.search.seasonCards('example').filter({ hasText: `${title} Story` })
  await card('Harbor 20').scrollIntoViewIfNeeded()
  await expect(card('Harbor 1')).not.toBeInViewport()

  await popup.search.openResult(card('Harbor 20'))
  await expect(popup.seasonDetails.episode('example')).toBeVisible()
  await page.goBack()
  await expect(card('Harbor 20')).toBeInViewport()
  await expect(card('Harbor 1')).not.toBeInViewport()

  await openPopup(page, extensionId)
  await expect(page).toHaveURL(/#\/search$/)
  await expect(card('Harbor 20')).toBeInViewport()
  await expect(card('Harbor 1')).not.toBeInViewport()
})

test('reopened popup past the idle limit starts with an empty search', async ({
  page,
  extensionId,
  da,
}) => {
  await da.storage.setRaw('session', ROUTE_KEY, {
    ...lastRoute('/search', 3 * 60 * 1000),
    state: { search: { keyword: 'harbor' } },
  })

  await openPopup(page, extensionId)
  await expect(page).toHaveURL(/#\/mount$/)

  const popup = await Popup.open(page, extensionId, '/search')
  await expect(popup.search.input).toHaveValue('')
})

test('the library filter comes back when the popup reopens', async ({
  context,
  page,
  extensionId,
  da,
}) => {
  await applyProfile(context, da, {
    providers: { example: { enabled: true } },
  })
  const season = await da.season.add(makeExampleSeason())
  await da.episode.add(makeExampleEpisode(season.id))

  const popup = await Popup.open(page, extensionId, '/mount')
  await popup.mount.waitForSeason(season.id)
  await popup.mount.filter('zzzz')
  await expect(popup.mount.noMatches()).toContainText('zzzz')

  await openPopup(page, extensionId)
  await expect(page).toHaveURL(/#\/mount$/)
  await expect(popup.mount.noMatches()).toContainText('zzzz')
  await expect(popup.mount.seasonItem(season.id)).toBeHidden()
})

test('the library filter is cleared when the popup reopens past the idle limit', async ({
  context,
  page,
  extensionId,
  da,
}) => {
  await applyProfile(context, da, {
    providers: { example: { enabled: true } },
  })
  const season = await da.season.add(makeExampleSeason())
  await da.episode.add(makeExampleEpisode(season.id))
  await da.storage.setRaw('session', ROUTE_KEY, {
    ...lastRoute('/mount', 3 * 60 * 1000),
    state: { mount: { filter: 'zzzz' } },
  })

  await openPopup(page, extensionId)
  const mount = new MountPage(page)
  await expect(page).toHaveURL(/#\/mount$/)
  await mount.waitForSeason(season.id)
  await expect(mount.noMatches()).toBeHidden()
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

test('a stored season that no longer exists reopens on search', async ({
  page,
  extensionId,
  da,
}) => {
  await da.storage.setRaw(
    'session',
    ROUTE_KEY,
    lastRoute('/search/season?id=99999')
  )

  await openPopup(page, extensionId)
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
