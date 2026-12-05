import { Popup } from '../../pom/Popup'
import { expect, test } from '../../setup/fixtures'
import { uiTextPart } from '../../setup/i18n'
import { applyProfile } from '../../setup/profile'

/**
 * Refresh Metadata via the season's context menu in the DanmakuTree. No
 * shipped source has a season pipeline, so the spec authors a custom source
 * with one, seeds its season with a stale title, clicks Refresh against the
 * mocked season endpoint, and asserts the success toast, the fresh title on
 * the tree row, and the DB record re-upserted (version bumped, title replaced).
 */

const STALE_TITLE = '旧标题 (stale)'
const FRESH_TITLE = '葬送的芙莉莲'
const MANIFEST_ID = 'user:refreshable'
const SEASON_URL = /meta\.refresh\.invalid\/show\//

const REFRESHABLE_MANIFEST = JSON.stringify({
  apiVersion: 1,
  id: MANIFEST_ID,
  name: 'Refreshable',
  version: '1.0.0',
  hosts: ['meta.refresh.invalid'],
  identityFields: [],
  season: [
    {
      inputs: ['showId'],
      steps: [
        {
          type: 'http',
          id: 'show',
          request: {
            method: 'GET',
            url: "'https://meta.refresh.invalid/show/' & showId",
          },
        },
      ],
      output:
        "{ 'providerIds': { 'showId': show.id }, 'indexedId': show.id, 'title': show.title, 'type': 'TV' }",
    },
  ],
})

test('mount tree: refresh metadata replaces stale season info', async ({
  context,
  page,
  extensionId,
  da,
}) => {
  await applyProfile(context, da, {
    network: [
      {
        pattern: SEASON_URL,
        respond: (route) =>
          route.fulfill({ json: { id: 'show-1', title: FRESH_TITLE } }),
      },
    ],
  })

  const popup = await Popup.open(page, extensionId, '/providers')
  await popup.providers.authorManifest()
  await popup.providers.setManifestJson(REFRESHABLE_MANIFEST)
  await expect(popup.providers.manifestValid()).toBeVisible()
  await popup.providers.save()
  await popup.toast.expectSuccess(uiTextPart('providers.editor.manifest.saved'))

  const configs = await da.providerConfig.list()
  const config = configs.find((c) => c.manifestId === MANIFEST_ID)
  expect(config).toBeDefined()

  const seeded = await da.season.add({
    manifestId: MANIFEST_ID,
    providerConfigId: config?.id ?? '',
    providerIds: { showId: 'show-1' },
    indexedId: 'show-1',
    title: STALE_TITLE,
    type: 'TV',
    schemaVersion: 1,
  })
  expect(seeded.version).toBe(1)
  await da.episode.add({
    providerIds: { episodeId: 'ep-1' },
    indexedId: 'ep-1',
    title: 'Ep1',
    episodeNumber: '1',
    seasonId: seeded.id,
    comments: [],
    commentCount: 0,
    schemaVersion: 4,
    lastChecked: 0,
  })

  await Popup.open(page, extensionId, '/mount')
  const seasonItem = await popup.mount.waitForSeason(seeded.id)

  await popup.mount.openItemMenu(seasonItem, 'refresh')

  await popup.toast.expectSuccess(uiTextPart('common.success'))
  await expect(seasonItem).toContainText(FRESH_TITLE)
  await expect(seasonItem).not.toContainText(STALE_TITLE)

  await expect
    .poll(async () => (await da.season.get(seeded.id))?.version)
    .toBeGreaterThan(1)

  const refreshed = await da.season.get(seeded.id)
  expect(refreshed?.title).toBe(FRESH_TITLE)
})
