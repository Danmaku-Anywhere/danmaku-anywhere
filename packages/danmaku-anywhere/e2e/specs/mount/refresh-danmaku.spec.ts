import { mockExampleSource } from '../../network/exampleSource'
import { Popup } from '../../pom/Popup'
import { makeExampleEpisode, makeExampleSeason } from '../../setup/exampleSeed'
import { expect, test } from '../../setup/fixtures'
import { applyProfile } from '../../setup/profile'

/**
 * Refresh Danmaku from an episode's context menu in the DanmakuTree.
 * Seeds an episode, clicks the per-episode Refresh action against mocked
 * danmaku endpoints, and asserts the episode row's comment count. A
 * refresh that brings more comments replaces the stored ones; one that brings
 * fewer keeps the stored ones and shows a warning naming both counts.
 */

function storedComments(count: number) {
  return Array.from({ length: count }, (_, i) => ({
    p: `${i + 1},1,16777215`,
    m: `stored ${i + 1}`,
  }))
}

test('mount tree: refresh danmaku fetches new comments for an episode', async ({
  context,
  page,
  extensionId,
  da,
}) => {
  await applyProfile(context, da, {
    providers: { example: { enabled: true } },
    network: [mockExampleSource()],
  })

  const season = await da.season.add(makeExampleSeason())
  const episode = await da.episode.add(makeExampleEpisode(season.id))
  expect(episode.commentCount).toBe(0)

  const popup = await Popup.open(page, extensionId, '/mount')
  await popup.mount.waitForSeason(season.id)
  await popup.mount.expandSeason(season.id)

  const episodeItem = await popup.mount.episodeItem(episode.id).first()
  await expect(episodeItem).toBeVisible()

  await popup.mount.openItemMenu(episodeItem, 'refresh')

  await expect
    .poll(async () => (await da.episode.get(episode.id))?.commentCount)
    .toBeGreaterThan(0)

  const refreshed = await da.episode.get(episode.id)
  await expect(popup.mount.episodeCommentCount(episode.id)).toHaveText(
    String(refreshed?.commentCount)
  )
})

test('mount tree: a refresh that returns fewer comments keeps the stored ones', async ({
  context,
  page,
  extensionId,
  da,
}) => {
  await applyProfile(context, da, {
    providers: { example: { enabled: true } },
    network: [mockExampleSource()],
  })

  const season = await da.season.add(makeExampleSeason())
  const episode = await da.episode.add(
    makeExampleEpisode(season.id, { comments: storedComments(5) })
  )

  const popup = await Popup.open(page, extensionId, '/mount')
  await popup.mount.waitForSeason(season.id)
  await popup.mount.expandSeason(season.id)

  const episodeItem = await popup.mount.episodeItem(episode.id).first()
  await expect(episodeItem).toBeVisible()

  await popup.mount.openItemMenu(episodeItem, 'refresh')

  await popup.toast.expectWarning(/3\D+5\D/)
  await expect(popup.toast.bySeverity('success')).toHaveCount(0)
  await expect(popup.mount.episodeCommentCount(episode.id)).toHaveText('5')
  expect((await da.episode.get(episode.id))?.commentCount).toBe(5)
})
