import { mockCatalogWithExampleAs } from '../../network/catalog'
import { mockDandanplay } from '../../network/dandanplay'
import {
  exampleSourceFixtures,
  mockExampleSource,
} from '../../network/exampleSource'
import { IntegrationPage } from '../../pom/IntegrationPage'
import { Popup } from '../../pom/Popup'
import { expect, test } from '../../setup/fixtures'
import { loadJsonFixture } from '../../setup/fixturesLoader'
import { uiText } from '../../setup/i18n'
import {
  buildFixtureIntegrationPolicy,
  FIXTURE_EPISODE_TITLE,
  seedXPathIntegration,
} from '../../setup/integration'
import { applyProfile } from '../../setup/profile'

/**
 * Sharing downloaded comments. It starts off and a download then sends
 * nothing. After the user turns it on in the advanced settings, a download is
 * uploaded with the show, the episode and the comments, without commenter ids.
 * When the first source had the episode but refused its comments, the upload
 * from the second source also names the first one's episode.
 */

const SOURCE = 'renren'

test.use({ catalogMock: mockCatalogWithExampleAs(SOURCE) })

test('a download is shared only after the user turns sharing on', async ({
  context,
  page,
  extensionId,
  da,
}) => {
  test.setTimeout(90_000)
  const uploads: unknown[] = []
  await applyProfile(context, da, {
    customProviders: [
      {
        id: SOURCE,
        manifestId: SOURCE,
        name: 'Example Video',
        enabled: true,
        configValues: {},
      },
    ],
    network: [
      mockExampleSource(),
      {
        pattern: '**/auth/get-session*',
        respond: (route) => route.fulfill({ json: null }),
      },
      {
        pattern: '**/ddp/collect/comments',
        respond: (route) => {
          uploads.push(route.request().postDataJSON())
          return route.fulfill({ status: 204 })
        },
      },
    ],
  })

  const popup = await Popup.open(page, extensionId)
  await popup.search.submit('harbor')
  await popup.search.openFirstResult(SOURCE)
  const first = await popup.seasonDetails.fetchDanmakuForFirstEpisode(SOURCE)
  await popup.seasonDetails.expectCommentCountToBe(first, 3)

  await Popup.open(page, extensionId, '/options/advanced')
  const setting = popup.options.toggleFor(uiText('optionsPage.shareComments'))
  await expect(setting).not.toBeChecked()
  await setting.click()
  await expect(setting).toBeChecked()

  await Popup.open(page, extensionId)
  await popup.search.submit('harbor')
  await popup.search.openFirstResult(SOURCE)
  const second = popup.seasonDetails.episode(SOURCE, 1)
  await second.click()
  await popup.seasonDetails.expectCommentCountToBe(second, 3)

  await expect.poll(() => uploads.length, { timeout: 45_000 }).toBe(1)
  expect(uploads).toEqual([
    {
      v: 1,
      site: SOURCE,
      episodeId: 'ep-2',
      show: { title: 'Starlight Harbor', year: 2023 },
      episode: { number: 2, title: 'The Lighthouse' },
      comments: [
        { p: '5,1,16777215', m: 'hello' },
        { p: '12.345,1,16711680', m: '测试' },
        { p: expect.stringMatching(/^[\d.]+,1,\d+$/), m: 'world' },
      ],
    },
  ])
})

test('a fallback download is shared with the episode the first source had', async ({
  context,
  page,
  da,
}) => {
  const uploads: unknown[] = []
  const firstSource = mockDandanplay({
    search: {
      success: true,
      errorCode: 0,
      animes: [
        {
          animeId: 1,
          bangumiId: '1',
          animeTitle: FIXTURE_EPISODE_TITLE,
          type: 'tvseries',
          episodeCount: 3,
        },
      ],
    },
    bangumi: loadJsonFixture('ddp-bangumi.json'),
    comments: {},
  })
  // Only the address the build ships with counts as our own server.
  await expect.poll(() => da.providerConfig.hasSeeded()).toBe(true)
  const shipped = await da.providerConfig.get('dandanplay')
  await applyProfile(context, da, {
    providers: {
      dandanplay: { enabled: true, options: shipped?.configValues },
    },
    customProviders: [
      {
        id: SOURCE,
        manifestId: SOURCE,
        name: 'Example Video',
        enabled: true,
        configValues: {},
      },
    ],
    extensionOptions: { shareComments: true },
    network: [
      firstSource,
      {
        pattern: /\/ddp\/api\/v2\/comment\//,
        respond: (route) =>
          route.fulfill({
            status: 429,
            headers: { 'X-DDP-Quota-Refused': 'refused' },
            body: '{}',
          }),
      },
      mockExampleSource(
        exampleSourceFixtures({
          search: {
            shows: [
              {
                id: 'show-1',
                title: FIXTURE_EPISODE_TITLE,
                type: 'Animation',
                episodeCount: 12,
              },
            ],
          },
        })
      ),
      {
        pattern: '**/ddp/collect/comments',
        respond: (route) => {
          uploads.push(route.request().postDataJSON())
          return route.fulfill({ status: 204 })
        },
      },
    ],
  })
  await seedXPathIntegration(da, {
    patterns: ['https://da-test.invalid/*'],
    policy: buildFixtureIntegrationPolicy(),
  })
  await da.mount.waitForRegistration('https://da-test.invalid/*', 5_000)

  await page.bringToFront()
  await new IntegrationPage(page).open(
    'https://da-test.invalid/native/',
    'native-video.html'
  )

  await expect.poll(() => uploads.length, { timeout: 45_000 }).toBe(1)
  expect(uploads).toMatchObject([
    { site: SOURCE, episodeId: 'ep-1', ddpEpisodeId: 183980001 },
  ])
})
