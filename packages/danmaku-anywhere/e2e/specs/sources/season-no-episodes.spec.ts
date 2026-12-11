import {
  exampleSourceFixtures,
  mockExampleSource,
} from '../../network/exampleSource'
import { Popup } from '../../pom/Popup'
import { expect, test } from '../../setup/fixtures'
import { uiText } from '../../setup/i18n'
import { applyProfile } from '../../setup/profile'

/**
 * A search result whose source returns no episodes, such as a show the site
 * took down. Opening it shows a message saying the source has none, instead
 * of an empty list, and hides the episode filter and the follow button.
 * Filtering a normal season down to nothing says no episode matches.
 */

test('a season with no episodes says so', async ({
  context,
  page,
  extensionId,
  da,
}) => {
  await applyProfile(context, da, {
    providers: { example: { enabled: true } },
    network: [
      mockExampleSource(exampleSourceFixtures({ episodes: { episodes: [] } })),
    ],
  })

  const popup = await Popup.open(page, extensionId)
  await popup.search.submit('harbor')
  await popup.search.openFirstResult('example')

  await expect(popup.seasonDetails.emptyMessage()).toHaveText(
    uiText('searchPage.noEpisodes')
  )
  await expect(popup.seasonDetails.filterInput()).toBeHidden()
  await expect(popup.seasonDetails.followButton()).toBeHidden()
})

test('a filter that matches no episode says so', async ({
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
  await expect(popup.seasonDetails.followButton()).toBeVisible()

  await popup.seasonDetails.filter('no such episode')

  await expect(popup.seasonDetails.emptyMessage()).toHaveText(
    uiText('searchPage.noMatchingEpisodes')
  )
})
