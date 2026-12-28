import { Popup } from '../../pom/Popup'
import { makeExampleEpisode, makeExampleSeason } from '../../setup/exampleSeed'
import { expect, test } from '../../setup/fixtures'
import { uiText } from '../../setup/i18n'
import { applyProfile } from '../../setup/profile'

/**
 * Delete on the DanmakuTree (/mount) via the context menu, after a confirm.
 *   - Season: warns that all of it goes, then the row, its DB records and its
 *     entry on the title mapping page are gone.
 *   - Local danmaku: warns that files the filter hides go too, and they do.
 *   - Episode: only that row goes; its season and sibling stay.
 */

const MAPPED_TITLE = 'Mapped page title'

test('mount tree: delete season removes it + cascades episodes', async ({
  context,
  page,
  extensionId,
  da,
}) => {
  await applyProfile(context, da, {
    providers: { example: { enabled: true } },
  })

  const season = await da.season.add(makeExampleSeason())
  const ep = await da.episode.add(
    makeExampleEpisode(season.id, { episodeId: 'ep-1', episodeNumber: '1' })
  )

  const popup = await Popup.open(page, extensionId, '/mount')
  const seasonItem = await popup.mount.waitForSeason(season.id)

  // Only the content script's floating panel creates title mappings, so this
  // sends the message that panel sends.
  await page.evaluate(
    (input) => chrome.runtime.sendMessage({ method: 'seasonMapAdd', input }),
    {
      key: MAPPED_TITLE,
      seasons: { [season.providerConfigId]: season.id },
      seasonIds: [season.id],
    }
  )
  await Popup.open(page, extensionId, '/title-mapping')
  await expect(page.getByText(MAPPED_TITLE, { exact: true })).toBeVisible()
  await Popup.open(page, extensionId, '/mount')

  await popup.mount.openItemMenu(seasonItem, 'delete')
  await popup.dialog.expectBody(
    uiText('mountPage.confirmDeleteSeasons', { count: 1 })
  )
  await popup.dialog.confirm()

  await expect(seasonItem).toBeHidden()

  await expect.poll(() => da.season.get(season.id)).toBeUndefined()
  await expect.poll(() => da.episode.get(ep.id)).toBeUndefined()

  await Popup.open(page, extensionId, '/title-mapping')
  await expect(page.getByText(uiText('titleMapping.empty'))).toBeVisible()
  await expect(page.getByText(MAPPED_TITLE, { exact: true })).toBeHidden()
})

test('mount tree: deleting local danmaku warns that hidden files go too', async ({
  context,
  page,
  extensionId,
  da,
}) => {
  await applyProfile(context, da, {})
  for (const title of ['Alpha.xml', 'Beta.xml']) {
    await da.episode.addCustom({
      title,
      comments: [],
      commentCount: 0,
      schemaVersion: 4,
    })
  }

  const popup = await Popup.open(page, extensionId, '/mount')
  const localItem = popup.mount.treeItem('season-custom')
  await popup.mount.filter('Alpha')
  await expect(localItem.getByTestId('season-episode-count')).toHaveText('1')

  await popup.mount.openItemMenu(localItem, 'delete')
  await popup.dialog.expectBody(uiText('mountPage.confirmDeleteAllLocal'))
  await popup.dialog.confirm()

  await expect(localItem).toBeHidden()
  await expect.poll(() => da.episode.listCustom()).toEqual([])
})

test('mount tree: delete single episode keeps season + siblings', async ({
  context,
  page,
  extensionId,
  da,
}) => {
  await applyProfile(context, da, {
    providers: { example: { enabled: true } },
  })

  const season = await da.season.add(makeExampleSeason())
  const ep1 = await da.episode.add(
    makeExampleEpisode(season.id, { episodeId: 'ep-1', episodeNumber: '1' })
  )
  const ep2 = await da.episode.add(
    makeExampleEpisode(season.id, { episodeId: 'ep-2', episodeNumber: '2' })
  )

  const popup = await Popup.open(page, extensionId, '/mount')
  await popup.mount.waitForSeason(season.id)
  await popup.mount.expandSeason(season.id)

  const ep1Item = popup.mount.episodeItem(ep1.id)
  await expect(ep1Item).toBeVisible()

  await popup.mount.openItemMenu(ep1Item, 'delete')
  await popup.dialog.confirm()

  await expect(ep1Item).toBeHidden()

  await expect.poll(() => da.episode.get(ep1.id)).toBeUndefined()

  // Sibling + parent intact, checked in both UI and DB so a wider-than-
  // intended delete (or one that updates only one layer) is caught.
  await expect(popup.mount.episodeItem(ep2.id)).toBeVisible()
  await expect(popup.mount.seasonItem(season.id)).toBeVisible()
  const survivor = await da.episode.get(ep2.id)
  expect(survivor?.id).toBe(ep2.id)
  const survivingSeason = await da.season.get(season.id)
  expect(survivingSeason?.id).toBe(season.id)
})
