import type { Page } from '@playwright/test'
import {
  exampleSourceFixtures,
  mockExampleSource,
} from '../../network/exampleSource'
import type { DanmakuViewerPage } from '../../pom/DanmakuViewerPage'
import { Popup } from '../../pom/Popup'
import type { DaClient } from '../../setup/daClient'
import { expect, test } from '../../setup/fixtures'
import { loadJsonFixture } from '../../setup/fixturesLoader'
import { applyProfile } from '../../setup/profile'

/**
 * Segmented danmaku fetch through a manifest source (search → episodes →
 * danmaku index → one request per segment). Happy path asserts the exact count both segments
 * total and that each one's text renders in the danmaku viewer. Partial
 * failure 404s one of two segments and asserts only the survivor's comments
 * land. Malformed path serves a comment with no text and asserts it is
 * dropped while the well-formed ones persist.
 */

async function openDanmakuViewer(
  page: Page,
  extensionId: string,
  da: DaClient
): Promise<DanmakuViewerPage> {
  const [season] = await da.season.list()
  const popup = await Popup.open(page, extensionId, '/mount')
  await popup.mount.waitForSeason(season.id)
  await popup.mount.expandSeason(season.id)
  const episodeItem = popup.mount.episodeItems().first()
  await expect(episodeItem).toBeVisible()
  await popup.mount.openItemMenu(episodeItem, 'view')
  return popup.danmakuViewer
}

test('manifest source: search → season → episode → fetch danmaku', async ({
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
  await popup.search.submit('frieren')
  await popup.search.openFirstResult('example')
  const episode =
    await popup.seasonDetails.fetchDanmakuForFirstEpisode('example')
  await popup.seasonDetails.expectCommentCountToBe(episode, 3)

  const viewer = await openDanmakuViewer(page, extensionId, da)

  await expect(viewer.commentRow('hello')).toBeVisible()
  await expect(viewer.commentRow('测试')).toBeVisible()
  await expect(viewer.commentRow('world')).toBeVisible()
})

test('manifest source: a failed danmaku segment does not drop the overlay', async ({
  context,
  page,
  extensionId,
  da,
}) => {
  await applyProfile(context, da, {
    providers: { example: { enabled: true } },
    network: [
      mockExampleSource(
        exampleSourceFixtures({
          // Segment 30000 is omitted: the mock 404s it, so one forEach
          // iteration fails while the other yields segment 0's two comments.
          danmakuSegments: {
            '0': loadJsonFixture('example/danmaku-segment-0.json'),
          },
        })
      ),
    ],
  })

  const popup = await Popup.open(page, extensionId)
  await popup.search.submit('frieren')
  await popup.search.openFirstResult('example')
  const episode =
    await popup.seasonDetails.fetchDanmakuForFirstEpisode('example')
  await popup.seasonDetails.expectCommentCountToBe(episode, 2)
})

test('manifest source: a malformed comment is dropped without losing the batch', async ({
  context,
  page,
  extensionId,
  da,
}) => {
  await applyProfile(context, da, {
    providers: { example: { enabled: true } },
    network: [
      mockExampleSource(
        exampleSourceFixtures({
          // The malformed segment's second entry has no `text`, so the
          // pipeline emits it without the `m` the comment schema requires.
          danmakuSegments: {
            '0': loadJsonFixture('example/danmaku-segment-malformed.json'),
            '30000': loadJsonFixture('example/danmaku-segment-30000.json'),
          },
        })
      ),
    ],
  })

  const popup = await Popup.open(page, extensionId)
  await popup.search.submit('frieren')
  await popup.search.openFirstResult('example')
  const episode =
    await popup.seasonDetails.fetchDanmakuForFirstEpisode('example')
  await popup.seasonDetails.expectCommentCountToBe(episode, 2)

  const viewer = await openDanmakuViewer(page, extensionId, da)

  await expect(viewer.commentRow('kept')).toBeVisible()
  await expect(viewer.commentRow('world')).toBeVisible()
  await expect(viewer.commentRows()).toHaveCount(2)
})
