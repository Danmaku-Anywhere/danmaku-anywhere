import { expect } from '@playwright/test'
import { mockDandanplay } from '../../network/dandanplay'
import { mockExampleSource } from '../../network/exampleSource'
import { Popup } from '../../pom/Popup'
import { test } from '../../setup/fixtures'
import { loadJsonFixture } from '../../setup/fixturesLoader'
import { applyProfile } from '../../setup/profile'

/**
 * Returning from season details must not reopen the history dropdown over the
 * source chips: the remount refocuses the input, but a committed search keeps
 * openOnFocus suppressed so the chips stay clickable. Typing still reopens
 * history, and a fresh popup with no committed search still auto-opens it.
 */

test('returning from season details keeps the history dropdown off the source chips', async ({
  context,
  page,
  extensionId,
  da,
}) => {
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
  await expect(popup.search.sourceChip('example')).toBeVisible()

  await popup.search.openFirstResult('dandanplay')

  await page.goBack()

  await expect(popup.search.input).toHaveValue('frieren')
  await expect(popup.search.sourceChip('example')).toBeVisible()
  await expect(popup.search.historyOption('frieren')).toBeHidden()

  await popup.search.sourceChip('example').click()
  await expect(popup.search.sourceChip('example')).toHaveAttribute(
    'aria-pressed',
    'true'
  )
  await expect(popup.search.seasonCard('example')).toBeVisible()

  await popup.search.input.fill('fri')
  await expect(popup.search.historyOption('frieren')).toBeVisible()
})

test('history auto-opens on focus for a fresh search', async ({
  context,
  page,
  extensionId,
  da,
}) => {
  await applyProfile(context, da, {
    providers: {
      dandanplay: { enabled: true },
    },
    rawStorage: [
      {
        area: 'local',
        key: 'searchHistory',
        value: { data: { entries: ['frieren'] }, version: 1 },
      },
    ],
  })

  const popup = await Popup.open(page, extensionId)

  await expect(popup.search.historyOption('frieren')).toBeVisible()
})
