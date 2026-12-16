import type { CommentEntity } from '@danmaku-anywhere/danmaku-model'
import { mockLoginProbes } from '../../network/loginProbes'
import { Popup } from '../../pom/Popup'
import { makeExampleEpisode, makeExampleSeason } from '../../setup/exampleSeed'
import { expect, test } from '../../setup/fixtures'
import { uiTextPart } from '../../setup/i18n'
import { applyProfile } from '../../setup/profile'

/**
 * A season belongs to the config id that fetched it. Deleting a source
 * configured under its manifest id orphans its season, and re-adding it
 * under that id reattaches it with Follow re-enabled.
 */

const COMMENTS: CommentEntity[] = [
  { p: '1,1,16777215', m: 'first' },
  { p: '2,1,16777215', m: 'second' },
]

const EXAMPLE_CONFIG = {
  id: 'example',
  manifestId: 'example',
  name: 'Example Video',
  enabled: true,
  configValues: {},
}

test('a season reparents when its source config is re-added', async ({
  context,
  page,
  extensionId,
  da,
}) => {
  await applyProfile(context, da, {
    providers: { example: { enabled: true } },
    network: mockLoginProbes(),
  })

  const season = await da.season.add(makeExampleSeason())
  await da.episode.add(makeExampleEpisode(season.id, { comments: COMMENTS }))

  const popup = await Popup.open(page, extensionId, '/mount')
  await popup.mount.waitForSeason(season.id)
  await expect(popup.mount.seasonOrphanedBadge(season.id)).toBeHidden()

  await Popup.open(page, extensionId, '/providers')
  await popup.providers.deleteProvider(/Example Video|示例视频/)
  await popup.dialog.confirm()
  await popup.toast.expectSuccess(uiTextPart('providers.alert.deleted'))

  await Popup.open(page, extensionId, '/mount')
  await popup.mount.waitForSeason(season.id)
  await expect(popup.mount.seasonOrphanedBadge(season.id)).toBeVisible()

  const remaining = await da.providerConfig.list()
  await da.providerConfig.set([...remaining, EXAMPLE_CONFIG])

  await Popup.open(page, extensionId, '/mount')
  const seasonItem = await popup.mount.waitForSeason(season.id)
  await expect(popup.mount.seasonOrphanedBadge(season.id)).toBeHidden()

  await popup.mount.openContextMenu(seasonItem)
  await expect(popup.mount.contextMenuItem('bookmarkAdd')).toBeEnabled()
})
