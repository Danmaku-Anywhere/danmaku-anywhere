import { expect } from '@playwright/test'
import { mockDandanplay } from '../../network/dandanplay'
import { mockTencent, tencentFixtures } from '../../network/tencent'
import { Popup } from '../../pom/Popup'
import { test } from '../../setup/fixtures'
import { loadJsonFixture } from '../../setup/fixturesLoader'
import { applyProfile } from '../../setup/profile'

/**
 * Source filter chips fetch lazily: only the active chip's provider
 * dispatches a search request on submit. Switching to an inactive chip
 * triggers that provider's fetch on click. Asserts no Tencent search
 * request lands until the Tencent chip is selected, then at least one
 * fires.
 */

test('search chips: only active provider fetches; clicking inactive chip dispatches', async ({
  context,
  page,
  extensionId,
  da,
}) => {
  const tencentSearchUrls: string[] = []
  context.on('request', (request) => {
    if (/MultiTerminalSearch\/MbSearch/.test(request.url())) {
      tencentSearchUrls.push(request.url())
    }
  })

  await applyProfile(context, da, {
    providers: {
      dandanplay: { enabled: true },
      tencent: { enabled: true },
    },
    network: [
      mockDandanplay({
        search: loadJsonFixture('ddp-search.json'),
        bangumi: loadJsonFixture('ddp-bangumi.json'),
        comments: loadJsonFixture('ddp-comments.json'),
      }),
      ...mockTencent(tencentFixtures()),
    ],
  })

  const popup = await Popup.open(page, extensionId)
  await popup.search.submit('frieren')

  await expect(popup.search.seasonCard('DanDanPlay')).toBeVisible()

  expect(
    tencentSearchUrls,
    'tencent search must not fire while tencent chip is inactive'
  ).toEqual([])

  await popup.search.sourceChip('Tencent').click()

  await expect(popup.search.seasonCard('Tencent')).toBeVisible()
  expect(tencentSearchUrls.length).toBeGreaterThanOrEqual(1)
})
