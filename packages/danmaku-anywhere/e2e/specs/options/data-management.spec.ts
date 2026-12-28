import { Popup } from '../../pom/Popup'
import { makeExampleEpisode, makeExampleSeason } from '../../setup/exampleSeed'
import { expect, test } from '../../setup/fixtures'
import { uiText, uiTextPart } from '../../setup/i18n'
import { applyProfile } from '../../setup/profile'

/**
 * Data Management "Purge Now". With the retention policy on, it first asks for
 * confirmation and names how many episodes will go, deletes only those once
 * confirmed, and reports the count in episodes. Cancelling deletes nothing.
 * With the policy off the button is disabled and the page says why. Wiping the
 * library asks twice, then empties it: episodes, seasons and follows are gone.
 */

const DAY = 24 * 60 * 60 * 1000

// The options pages read the auth session for the account card. Stub it to
// "no session".
test.beforeEach(async ({ context }) => {
  await context.route('**/auth/get-session*', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: 'null',
    })
  )
})
const PURGE_NOW = uiText('optionsPage.retentionPolicy.purgeNow')
const DANGER_ZONE = uiText('optionsPage.dataManagement.dangerZone')
const WIPE = uiText('optionsPage.dataManagement.wipeDanmakuData')

async function seedEpisodes(da: import('../../setup/daClient').DaClient) {
  const season = await da.season.add(makeExampleSeason())
  const old = await Promise.all(
    ['ep-1', 'ep-2'].map((episodeId, i) =>
      da.episode.add(
        makeExampleEpisode(season.id, {
          episodeId,
          episodeNumber: String(i + 1),
        })
      )
    )
  )
  const recent = await da.episode.add(
    makeExampleEpisode(season.id, { episodeId: 'ep-3', episodeNumber: '3' })
  )
  for (const episode of old) {
    await da.episode.setTimeUpdated(episode.id, Date.now() - 60 * DAY)
  }
  return { old, recent }
}

test('purge now confirms with the episode count before deleting', async ({
  context,
  page,
  extensionId,
  da,
}) => {
  await applyProfile(context, da, {
    providers: { example: { enabled: true } },
    extensionOptions: {
      retentionPolicy: { enabled: true, deleteCommentsAfter: 30 },
    },
  })
  const { old, recent } = await seedEpisodes(da)

  const popup = await Popup.open(page, extensionId, '/options/data-management')
  await page.getByRole('button', { name: PURGE_NOW }).click()

  await popup.dialog.expectBody(
    uiTextPart('optionsPage.retentionPolicy.purgeConfirm.content', {
      count: 2,
      days: 30,
    })
  )
  await popup.dialog.cancel()
  await popup.dialog.expectHidden()
  expect(await da.episode.get(old[0].id)).toBeDefined()

  await page.getByRole('button', { name: PURGE_NOW }).click()
  await popup.dialog.confirm()

  await popup.toast.expectSuccess(
    uiTextPart('optionsPage.retentionPolicy.alert.nEpisodesDeleted', {
      count: 2,
    })
  )
  await expect.poll(() => da.episode.get(old[0].id)).toBeUndefined()
  await expect.poll(() => da.episode.get(old[1].id)).toBeUndefined()
  expect(await da.episode.get(recent.id)).toBeDefined()
})

test('purge now is disabled while the retention policy is off', async ({
  context,
  page,
  extensionId,
  da,
}) => {
  await applyProfile(context, da, {
    providers: { example: { enabled: true } },
    extensionOptions: {
      retentionPolicy: { enabled: false, deleteCommentsAfter: 30 },
    },
  })
  const { old } = await seedEpisodes(da)

  await Popup.open(page, extensionId, '/options/data-management')

  await expect(page.getByRole('button', { name: PURGE_NOW })).toBeDisabled()
  await expect(
    page.getByText(uiTextPart('optionsPage.retentionPolicy.purgeDisabled'))
  ).toBeVisible()
  expect(await da.episode.get(old[0].id)).toBeDefined()
})

test('wiping the library asks twice, then removes episodes, seasons and follows', async ({
  context,
  page,
  extensionId,
  da,
}) => {
  await applyProfile(context, da, {
    providers: { example: { enabled: true } },
  })
  const { recent } = await seedEpisodes(da)
  await da.bookmark.add(recent.seasonId, [])

  const popup = await Popup.open(page, extensionId, '/mount')
  await popup.mount.waitForSeason(recent.seasonId)
  await Popup.open(page, extensionId, '/options/data-management')
  await page.getByRole('button', { name: DANGER_ZONE }).click()
  await page.getByRole('button', { name: WIPE }).click()
  await popup.dialog.expectBody(
    uiTextPart('optionsPage.dataManagement.wipeData.confirm1')
  )
  await popup.dialog.confirm()
  await expect(
    page.getByText(uiTextPart('optionsPage.dataManagement.wipeData.confirm1'))
  ).toBeHidden()
  await popup.dialog.expectBody(
    uiText('optionsPage.dataManagement.wipeData.confirm2')
  )
  await popup.dialog.confirm()

  await popup.toast.expectSuccess(uiText('common.success'))
  expect(await da.bookmark.list()).toEqual([])
  expect(await da.season.list()).toEqual([])
  expect(await da.episode.get(recent.id)).toBeUndefined()

  await Popup.open(page, extensionId, '/mount')
  await expect(
    page.getByText(uiTextPart('mountPage.libraryEmpty'))
  ).toBeVisible()
  await expect(popup.mount.seasonItem(recent.seasonId)).toBeHidden()
})
