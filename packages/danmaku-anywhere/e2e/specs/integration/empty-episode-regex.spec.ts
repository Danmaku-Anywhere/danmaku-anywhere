import type { Route } from '@playwright/test'
import { IntegrationPage } from '../../pom/IntegrationPage'
import { Toast } from '../../pom/Toast'
import { expect, test } from '../../setup/fixtures'
import { loadJsonFixture } from '../../setup/fixturesLoader'
import { uiTextStart } from '../../setup/i18n'
import {
  buildFixtureIntegrationPolicy,
  seedXPathIntegration,
} from '../../setup/integration'
import { applyProfile } from '../../setup/profile'

/**
 * An XPath integration whose episode regex is an empty pattern, which older
 * profiles hold for an untouched field, still auto-matches through a
 * DanDanPlay search. The page shows episode 2, so the episode has to come from
 * the page text rather than the default. Asserts the toast names episode 2 and
 * the danmaku overlay shows.
 */

const ORIGIN = 'https://da-test.invalid'
const NATIVE_URL = `${ORIGIN}/native/`
const MOUNT_PATTERN = `${ORIGIN}/*`
const SHOW = 'DA Integration Test'
const ANIME_ID = 1001

const DDP_SEARCH_URL = /\/ddp\/api\/v2\/search\/anime/
const DDP_BANGUMI_URL = /\/ddp\/api\/v2\/bangumi\//
const DDP_COMMENT_URL = /\/ddp\/api\/v2\/comment\//

const ANIME = {
  animeId: ANIME_ID,
  bangumiId: `${ANIME_ID}`,
  animeTitle: SHOW,
  type: 'tvseries',
  typeDescription: 'TV动画',
  imageUrl: `https://ddp-cdn.invalid/anime/${ANIME_ID}.jpg`,
  startDate: '2024-04-01T00:00:00',
  episodeCount: 3,
  rating: 0,
  isFavorited: false,
}

const DANDANPLAY = [
  {
    pattern: DDP_SEARCH_URL,
    respond: (route: Route) =>
      route.fulfill({
        json: {
          errorCode: 0,
          errorMessage: '',
          success: true,
          animes: [ANIME],
        },
      }),
  },
  {
    pattern: DDP_BANGUMI_URL,
    respond: (route: Route) =>
      route.fulfill({
        json: {
          errorCode: 0,
          errorMessage: '',
          success: true,
          bangumi: {
            ...ANIME,
            episodes: [1, 2, 3].map((n) => ({
              episodeId: ANIME_ID * 10000 + n,
              episodeTitle: `第${n}话`,
              episodeNumber: `${n}`,
            })),
          },
        },
      }),
  },
  {
    pattern: DDP_COMMENT_URL,
    respond: (route: Route) =>
      route.fulfill({ json: loadJsonFixture('ddp-comments.json') }),
  },
]

test('an empty episode regex reads the episode from the page text', async ({
  context,
  page,
  da,
}) => {
  await applyProfile(context, da, {
    providers: { dandanplay: { enabled: true } },
    network: DANDANPLAY,
  })
  const policy = buildFixtureIntegrationPolicy()
  policy.episode.regex = [{ value: '', quick: true }]
  await seedXPathIntegration(da, { patterns: [MOUNT_PATTERN], policy })
  await da.mount.waitForRegistration(MOUNT_PATTERN, 5_000)

  const integrationPage = new IntegrationPage(page)
  await page.bringToFront()
  await integrationPage.open(NATIVE_URL, 'native-video-episode-2.html')

  await new Toast(page).expectSuccess(
    uiTextStart('danmaku.alert.mounted', { name: /.*第2话.*/, count: 4 }),
    { timeout: 15_000 }
  )
  const mirror = await da.mount.waitForMount(undefined, 15_000)
  expect(mirror.isMounted).toBe(true)
  expect(mirror.episodeIds).toHaveLength(1)
  await expect(integrationPage.danmuContainer()).toBeVisible()
})
