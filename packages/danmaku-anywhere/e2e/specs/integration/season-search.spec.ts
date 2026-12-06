import type { BrowserContext, Page, Route } from '@playwright/test'
import { IntegrationPage } from '../../pom/IntegrationPage'
import { SearchPage } from '../../pom/SearchPage'
import { SelectorPage } from '../../pom/SelectorPage'
import { Toast } from '../../pom/Toast'
import type { DaClient } from '../../setup/daClient'
import { expect, test } from '../../setup/fixtures'
import { loadJsonFixture } from '../../setup/fixturesLoader'
import { uiTextPart, uiTextStart } from '../../setup/i18n'
import {
  buildFixtureIntegrationPolicy,
  seedXPathIntegration,
} from '../../setup/integration'
import { applyProfile } from '../../setup/profile'

/**
 * A page showing the season apart from the title is matched by searching the
 * bare title and letting the season pick the result; DanDanPlay answers only
 * the bare keyword here. One result on season 2 mounts on its own and the
 * toast names it; two results on season 2 open the selector with both under
 * "Likely" ahead of the other seasons, while a movie and a season too short
 * for the page's episode drop to the other group. One click on a row mounts
 * it, and "Search manually" opens the search with the bare title. Asserts
 * toast text, the selector's groups and row order, and the search box.
 */

const ORIGIN = 'https://da-test.invalid'
const NATIVE_URL = `${ORIGIN}/native/`
const MOUNT_PATTERN = `${ORIGIN}/*`
const SHOW = 'DA Integration Test'

const DDP_SEARCH_URL = /\/ddp\/api\/v2\/search\/anime/
const DDP_BANGUMI_URL = /\/ddp\/api\/v2\/bangumi\//
const DDP_COMMENT_URL = /\/ddp\/api\/v2\/comment\//

interface Anime {
  animeId: number
  animeTitle: string
  type?: string
  episodeCount?: number
}

function anime({
  animeId,
  animeTitle,
  type = 'tvseries',
  episodeCount = 12,
}: Anime) {
  return {
    animeId,
    bangumiId: `${animeId}`,
    animeTitle,
    type,
    typeDescription: 'TV动画',
    imageUrl: `https://ddp-cdn.invalid/anime/${animeId}.jpg`,
    startDate: '2024-04-01T00:00:00',
    episodeCount,
    rating: 0,
    isFavorited: false,
  }
}

function bangumi(entry: Anime) {
  return {
    errorCode: 0,
    errorMessage: '',
    success: true,
    bangumi: {
      ...anime(entry),
      episodes: [1, 2, 3].map((n) => ({
        episodeId: entry.animeId * 10000 + n,
        episodeTitle: `第${n}话`,
        episodeNumber: `${n}`,
      })),
    },
  }
}

// DanDanPlay knows the show only under its bare title: a keyword carrying the
// season finds nothing, which is the bug this spec guards against.
function mockDandanplay(animes: Anime[], keywords: string[]) {
  return [
    {
      pattern: DDP_SEARCH_URL,
      respond: (route: Route) => {
        const keyword =
          new URL(route.request().url()).searchParams.get('keyword') ?? ''
        keywords.push(keyword)
        const matches = keyword === SHOW ? animes : []
        return route.fulfill({
          json: {
            errorCode: 0,
            errorMessage: '',
            success: true,
            animes: matches.map(anime),
          },
        })
      },
    },
    {
      pattern: DDP_BANGUMI_URL,
      respond: (route: Route) => {
        const path = new URL(route.request().url()).pathname
        const entry = animes.find((a) => path.endsWith(`/${a.animeId}`))
        if (!entry) {
          return route.fulfill({ status: 404, body: `unknown anime: ${path}` })
        }
        return route.fulfill({ json: bangumi(entry) })
      },
    },
    {
      pattern: DDP_COMMENT_URL,
      respond: (route: Route) =>
        route.fulfill({ json: loadJsonFixture('ddp-comments.json') }),
    },
  ]
}

async function openSeasonPage(
  context: BrowserContext,
  page: Page,
  da: DaClient,
  animes: Anime[]
) {
  const keywords: string[] = []
  await applyProfile(context, da, {
    providers: { dandanplay: { enabled: true } },
    network: mockDandanplay(animes, keywords),
  })
  const policy = buildFixtureIntegrationPolicy()
  policy.season.selector = [
    { value: '//*[@data-testid="da-season"]', quick: true },
  ]
  await seedXPathIntegration(da, { patterns: [MOUNT_PATTERN], policy })
  await da.mount.waitForRegistration(MOUNT_PATTERN, 5_000)

  const integrationPage = new IntegrationPage(page)
  await page.bringToFront()
  await integrationPage.open(NATIVE_URL, 'native-video-season.html')
  return { integrationPage, keywords }
}

test('the only result on the page season mounts from a bare-title search', async ({
  context,
  page,
  da,
}) => {
  const { keywords } = await openSeasonPage(context, page, da, [
    { animeId: 1001, animeTitle: SHOW },
    { animeId: 1002, animeTitle: `${SHOW} 第二季` },
    { animeId: 1003, animeTitle: `${SHOW} 3rd Season` },
  ])

  const toast = new Toast(page)
  await toast.expectSuccess(mountedPattern(`${SHOW} 第二季`), {
    timeout: 15_000,
  })
  expect(keywords).toEqual([SHOW])
})

function mountedPattern(title: string): RegExp {
  return uiTextStart('danmaku.alert.mounted', {
    name: new RegExp(`.*${title}.*`),
    count: 4,
  })
}

const AMBIGUOUS_ANIMES: Anime[] = [
  { animeId: 1001, animeTitle: SHOW },
  { animeId: 1002, animeTitle: `${SHOW} 第二季` },
  { animeId: 1003, animeTitle: `${SHOW} 3rd Season` },
  { animeId: 1004, animeTitle: `${SHOW} Season 2` },
]

test('two results on the page season open the selector with them first', async ({
  context,
  page,
  da,
}) => {
  const { integrationPage } = await openSeasonPage(
    context,
    page,
    da,
    AMBIGUOUS_ANIMES
  )

  await expect(integrationPage.controllerWindow()).toBeVisible({
    timeout: 15_000,
  })
  const selector = new SelectorPage(page)
  const rows = selector.options('dandanplay')
  await expect(rows).toHaveCount(4)
  await expect(selector.titleOf(rows.nth(0))).toHaveText(`${SHOW} 第二季`)
  await expect(selector.titleOf(rows.nth(1))).toHaveText(`${SHOW} Season 2`)
  await expect(selector.titleOf(rows.nth(2))).toHaveText(SHOW)
  await expect(selector.titleOf(rows.nth(3))).toHaveText(`${SHOW} 3rd Season`)

  await expect(selector.likelyGroup().locator(rows)).toHaveCount(2)
  await expect(selector.othersGroup().locator(rows)).toHaveCount(2)
  await expect(rows.nth(0)).toContainText(
    uiTextPart('anime.numericSeason', { season: 2 })
  )
  await expect(rows.nth(2)).toContainText(
    uiTextPart('anime.numericSeason', { season: 1 })
  )
})

test('a movie and a season too short for the episode leave the "Likely" group', async ({
  context,
  page,
  da,
}) => {
  const { integrationPage } = await openSeasonPage(context, page, da, [
    { animeId: 1001, animeTitle: SHOW },
    { animeId: 1002, animeTitle: `${SHOW} 第二季` },
    { animeId: 1004, animeTitle: `${SHOW} Season 2` },
    { animeId: 1005, animeTitle: `${SHOW} Season 2 Movie`, type: 'movie' },
    { animeId: 1006, animeTitle: `${SHOW} S2 Mini`, episodeCount: 2 },
  ])

  await expect(integrationPage.controllerWindow()).toBeVisible({
    timeout: 15_000,
  })
  const selector = new SelectorPage(page)
  const rows = selector.options('dandanplay')
  const likely = selector.likelyGroup().locator(rows)
  const others = selector.othersGroup().locator(rows)
  await expect(likely).toHaveCount(2)
  await expect(selector.titleOf(likely.nth(0))).toHaveText(`${SHOW} 第二季`)
  await expect(selector.titleOf(likely.nth(1))).toHaveText(`${SHOW} Season 2`)
  await expect(others).toHaveCount(3)
})

test('one click on a row mounts that season', async ({ context, page, da }) => {
  const { integrationPage } = await openSeasonPage(
    context,
    page,
    da,
    AMBIGUOUS_ANIMES
  )

  await expect(integrationPage.controllerWindow()).toBeVisible({
    timeout: 15_000,
  })
  const selector = new SelectorPage(page)
  await selector.options('dandanplay').nth(1).click()

  const toast = new Toast(page)
  await toast.expectSuccess(mountedPattern(`${SHOW} Season 2`), {
    timeout: 15_000,
  })
  await expect(integrationPage.controllerWindow()).toBeHidden()
})

test('"Search manually" opens the search with the bare title', async ({
  context,
  page,
  da,
}) => {
  const { integrationPage } = await openSeasonPage(
    context,
    page,
    da,
    AMBIGUOUS_ANIMES
  )

  await expect(integrationPage.controllerWindow()).toBeVisible({
    timeout: 15_000,
  })
  const selector = new SelectorPage(page)
  await selector.searchManuallyButton().click()

  const searchPage = new SearchPage(page)
  await expect(searchPage.input).toHaveValue(SHOW)
})
