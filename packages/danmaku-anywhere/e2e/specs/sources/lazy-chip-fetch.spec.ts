import { expect } from '@playwright/test'
import { mockDandanplay } from '../../network/dandanplay'
import {
  EXAMPLE_SEARCH_URL,
  mockExampleSource,
} from '../../network/exampleSource'
import { Popup } from '../../pom/Popup'
import { test } from '../../setup/fixtures'
import { loadJsonFixture } from '../../setup/fixturesLoader'
import { applyProfile } from '../../setup/profile'

/**
 * Source filter chips fetch lazily: only the active chip's provider
 * dispatches a search request on submit. Switching to an inactive chip
 * triggers that provider's fetch on click. Asserts no example search
 * request lands until the example chip is selected, then at least one
 * fires.
 */

test('search chips: only active provider fetches; clicking inactive chip dispatches', async ({
  context,
  page,
  extensionId,
  da,
}) => {
  const exampleSearchUrls: string[] = []
  context.on('request', (request) => {
    if (EXAMPLE_SEARCH_URL.test(request.url())) {
      exampleSearchUrls.push(request.url())
    }
  })

  await applyProfile(context, da, {
    providers: {
      dandanplay: { enabled: true },
      example: { enabled: true },
    },
    network: [
      mockDandanplay({
        search: loadJsonFixture('ddp-search.json'),
        bangumi: loadJsonFixture('ddp-bangumi.json'),
        comments: loadJsonFixture('ddp-comments.json'),
      }),
      mockExampleSource(),
    ],
  })

  const popup = await Popup.open(page, extensionId)
  await popup.search.submit('frieren')

  await expect(popup.search.seasonCard('dandanplay')).toBeVisible()

  expect(
    exampleSearchUrls,
    'example search must not fire while its chip is inactive'
  ).toEqual([])

  await popup.search.sourceChip('example').click()

  await expect(popup.search.seasonCard('example')).toBeVisible()
  expect(exampleSearchUrls.length).toBeGreaterThanOrEqual(1)
})
