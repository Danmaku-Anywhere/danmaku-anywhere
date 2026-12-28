import { mockCatalogWithExampleAs } from '../../network/catalog'
import { mockExampleSource } from '../../network/exampleSource'
import { Popup } from '../../pom/Popup'
import { expect, test } from '../../setup/fixtures'
import { uiText } from '../../setup/i18n'
import { applyProfile } from '../../setup/profile'

/**
 * Sharing downloaded comments. It starts off and a download then sends
 * nothing. After the user turns it on in the advanced settings, a download is
 * uploaded with the show, the episode and the comments, without commenter ids.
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
