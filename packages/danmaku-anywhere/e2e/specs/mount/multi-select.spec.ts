import { Popup } from '../../pom/Popup'
import type { DaClient } from '../../setup/daClient'
import { makeExampleEpisode, makeExampleSeason } from '../../setup/exampleSeed'
import { expect, test } from '../../setup/fixtures'
import { uiText, uiTextPart } from '../../setup/i18n'
import { applyProfile } from '../../setup/profile'

/**
 * Multi-select bulk delete on the DanmakuTree (/mount). Ticked episodes are
 * the only thing deleted, even when a filter or a followed show's missing
 * downloads leave no other episode to tick: the hidden episodes, the season
 * and the follow stay in the tree and the DB. Ticking the season's own
 * checkbox deletes all of it, and the confirmation says so first, counting the
 * episodes ticked elsewhere on their own. After "Select all", one click on a
 * season takes it out of the selection, hidden episodes included.
 */

async function seedSeason(da: DaClient, episodeCount: number) {
  const season = await da.season.add(makeExampleSeason())
  const episodes = []
  for (let n = 1; n <= episodeCount; n++) {
    episodes.push(
      await da.episode.add(
        makeExampleEpisode(season.id, {
          episodeId: `ep-${n}`,
          episodeNumber: String(n),
        })
      )
    )
  }
  return { season, episodes }
}

test('mount tree: multi-select bulk delete removes every selected episode', async ({
  context,
  page,
  extensionId,
  da,
}) => {
  await applyProfile(context, da, {
    providers: { example: { enabled: true } },
  })

  const season = await da.season.add(makeExampleSeason())
  const seeded = await Promise.all([
    da.episode.add(
      makeExampleEpisode(season.id, { episodeId: 'ep-1', episodeNumber: '1' })
    ),
    da.episode.add(
      makeExampleEpisode(season.id, { episodeId: 'ep-2', episodeNumber: '2' })
    ),
    da.episode.add(
      makeExampleEpisode(season.id, { episodeId: 'ep-3', episodeNumber: '3' })
    ),
  ])

  const popup = await Popup.open(page, extensionId, '/mount')
  await popup.mount.waitForSeason(season.id)
  await popup.mount.expandSeason(season.id)

  // Episodes must be rendered before selectAll: it walks the visible tree.
  for (const ep of seeded) {
    await expect(popup.mount.episodeItem(ep.id)).toBeVisible()
  }

  await popup.mount.enterMultiSelect()
  await popup.mount.selectAll()
  await popup.mount.bulkDelete()
  await popup.dialog.confirm()

  for (const ep of seeded) {
    await expect(popup.mount.episodeItem(ep.id)).toBeHidden()
    await expect.poll(() => da.episode.get(ep.id)).toBeUndefined()
  }
})

test('mount tree: deleting the only episode a filter shows keeps the hidden ones', async ({
  context,
  page,
  extensionId,
  da,
}) => {
  await applyProfile(context, da, {
    providers: { example: { enabled: true } },
  })
  const { season, episodes } = await seedSeason(da, 3)
  const [ep1, ep2, ep3] = episodes

  const popup = await Popup.open(page, extensionId, '/mount')
  await popup.mount.waitForSeason(season.id)
  await popup.mount.expandSeason(season.id)
  await popup.mount.filter('Ep1')
  await expect(popup.mount.episodeItem(ep2.id)).toBeHidden()

  await popup.mount.enterMultiSelect()
  await popup.mount.itemCheckbox(popup.mount.episodeItem(ep1.id)).click()
  await popup.mount.bulkDelete()
  await popup.dialog.expectBody(
    uiText('mountPage.confirmDeleteMultiple', { count: 1 })
  )
  await popup.dialog.confirm()
  await expect(popup.mount.noMatches()).toBeVisible()
  await popup.mount.clearFilter()

  await expect(popup.mount.episodeItem(ep2.id)).toBeVisible()
  await expect(popup.mount.episodeItem(ep3.id)).toBeVisible()
  await expect(popup.mount.episodeItem(ep1.id)).toBeHidden()
  expect(await da.episode.get(ep1.id)).toBeUndefined()
  expect(await da.episode.get(ep2.id)).toBeDefined()
  expect(await da.episode.get(ep3.id)).toBeDefined()
})

test('mount tree: deleting the only downloaded episode of a followed show keeps the follow', async ({
  context,
  page,
  extensionId,
  da,
}) => {
  await applyProfile(context, da, {
    providers: { example: { enabled: true } },
  })
  const { season, episodes } = await seedSeason(da, 1)
  await da.bookmark.add(
    season.id,
    [1, 2, 3, 4, 5].map((n) => ({
      title: `Ep${n}`,
      indexedId: `ep-${n}`,
      episodeNumber: String(n),
      providerIds: { episodeId: `ep-${n}` },
    }))
  )

  const popup = await Popup.open(page, extensionId, '/mount')
  await popup.mount.waitForSeason(season.id)
  await popup.mount.expandSeason(season.id)
  const count = popup.mount.seasonEpisodeCount(season.id)
  await expect(count).toHaveText('1/5')

  await popup.mount.enterMultiSelect()
  await popup.mount
    .itemCheckbox(popup.mount.episodeItem(episodes[0].id))
    .click()
  await popup.mount.bulkDelete()
  await popup.dialog.confirm()

  await expect(count).toHaveText('0/5')
  await expect(popup.mount.stubItemsFor(season.id)).toHaveCount(5)
  expect(await da.episode.get(episodes[0].id)).toBeUndefined()
  expect(await da.season.get(season.id)).toBeDefined()
  expect(await da.bookmark.bySeason(season.id)).toBeDefined()
})

test('mount tree: one click takes a season out after selecting all', async ({
  context,
  page,
  extensionId,
  da,
}) => {
  await applyProfile(context, da, {
    providers: { example: { enabled: true } },
  })
  const { season, episodes } = await seedSeason(da, 3)
  const other = await da.season.add(
    makeExampleSeason({ indexedId: 'other-show', title: 'Other show' })
  )
  const otherEpisode = await da.episode.add(makeExampleEpisode(other.id))

  const popup = await Popup.open(page, extensionId, '/mount')
  const seasonItem = await popup.mount.waitForSeason(season.id)
  await popup.mount.filter('Ep1')

  await popup.mount.enterMultiSelect()
  await popup.mount.selectAll()
  await expect(seasonItem).toHaveAttribute('aria-checked', 'mixed')
  await popup.mount.itemCheckbox(seasonItem).click()
  await expect(seasonItem).toHaveAttribute('aria-checked', 'false')

  await popup.mount.bulkDelete()
  await popup.dialog.expectBody(
    uiText('mountPage.confirmDeleteMultiple', { count: 1 })
  )
  await popup.dialog.confirm()

  await expect(popup.mount.seasonItem(other.id)).toBeHidden()
  await expect(seasonItem).toBeVisible()
  expect(await da.episode.get(otherEpisode.id)).toBeUndefined()
  for (const ep of episodes) {
    expect(await da.episode.get(ep.id)).toBeDefined()
  }
})

test('mount tree: unticking a filtered season keeps the episodes the filter hides', async ({
  context,
  page,
  extensionId,
  da,
}) => {
  await applyProfile(context, da, {
    providers: { example: { enabled: true } },
  })
  const { season, episodes } = await seedSeason(da, 3)
  const other = await da.season.add(
    makeExampleSeason({ indexedId: 'other-show', title: 'Other show' })
  )
  const otherEpisode = await da.episode.add(makeExampleEpisode(other.id))

  const popup = await Popup.open(page, extensionId, '/mount')
  const seasonItem = await popup.mount.waitForSeason(season.id)
  await popup.mount.enterMultiSelect()
  await popup.mount.selectAll()
  await popup.mount.filter('Ep1')
  await popup.mount.itemCheckbox(seasonItem).click()
  await popup.mount.filter('')

  await expect(popup.mount.seasonEpisodeCount(season.id)).toHaveText('3')
  await expect(seasonItem).toHaveAttribute('aria-checked', 'false')

  await popup.mount.bulkDelete()
  await popup.dialog.expectBody(
    uiText('mountPage.confirmDeleteMultiple', { count: 1 })
  )
  await popup.dialog.confirm()

  await expect(popup.mount.seasonItem(other.id)).toBeHidden()
  await expect(seasonItem).toBeVisible()
  expect(await da.episode.get(otherEpisode.id)).toBeUndefined()
  for (const ep of episodes) {
    expect(await da.episode.get(ep.id)).toBeDefined()
  }
})

test('mount tree: ticking a season warns that all of it goes, then deletes it', async ({
  context,
  page,
  extensionId,
  da,
}) => {
  await applyProfile(context, da, {
    providers: { example: { enabled: true } },
  })
  const { season, episodes } = await seedSeason(da, 3)
  await da.bookmark.add(season.id, [])

  const popup = await Popup.open(page, extensionId, '/mount')
  const seasonItem = await popup.mount.waitForSeason(season.id)
  await popup.mount.filter('Ep1')

  await popup.mount.enterMultiSelect()
  await popup.mount.itemCheckbox(seasonItem).click()
  await popup.mount.bulkDelete()
  await popup.dialog.expectBody(
    uiText('mountPage.confirmDeleteSeasons', { count: 1 })
  )
  await popup.dialog.confirm()

  await expect(seasonItem).toBeHidden()
  await expect(
    page.getByText(uiTextPart('mountPage.libraryEmpty'))
  ).toBeVisible()
  await expect.poll(() => da.season.get(season.id)).toBeUndefined()
  expect(await da.bookmark.bySeason(season.id)).toBeUndefined()
  for (const ep of episodes) {
    expect(await da.episode.get(ep.id)).toBeUndefined()
  }
})

test('mount tree: deleting a season with episodes of another show counts both', async ({
  context,
  page,
  extensionId,
  da,
}) => {
  await applyProfile(context, da, {
    providers: { example: { enabled: true } },
  })
  const { season, episodes } = await seedSeason(da, 3)
  const [ep1, ep2, ep3] = episodes
  const other = await da.season.add(
    makeExampleSeason({ indexedId: 'other-show', title: 'Other show' })
  )
  await da.episode.add(makeExampleEpisode(other.id))

  const popup = await Popup.open(page, extensionId, '/mount')
  await popup.mount.waitForSeason(season.id)
  await popup.mount.expandSeason(season.id)

  await popup.mount.enterMultiSelect()
  const otherItem = popup.mount.seasonItem(other.id)
  await popup.mount.itemCheckbox(otherItem).click()
  await popup.mount.itemCheckbox(popup.mount.episodeItem(ep1.id)).click()
  await popup.mount.itemCheckbox(popup.mount.episodeItem(ep2.id)).click()
  await popup.mount.bulkDelete()
  await popup.dialog.expectBody(
    uiTextPart('mountPage.confirmDeleteSeasons', { count: 1 })
  )
  await popup.dialog.expectBody(
    uiTextPart('mountPage.confirmDeleteOtherEpisodes', { count: 2 })
  )
  await popup.dialog.confirm()

  await expect(otherItem).toBeHidden()
  await expect(popup.mount.episodeItem(ep1.id)).toBeHidden()
  await expect(popup.mount.episodeItem(ep2.id)).toBeHidden()
  await expect(popup.mount.episodeItem(ep3.id)).toBeVisible()
  expect(await da.season.get(other.id)).toBeUndefined()
  expect(await da.episode.get(ep1.id)).toBeUndefined()
  expect(await da.episode.get(ep2.id)).toBeUndefined()
  expect(await da.episode.get(ep3.id)).toBeDefined()
})
