import { expect } from '@playwright/test'
import {
  EXAMPLE_EPISODE_URL,
  mockExampleSource,
} from '../../network/exampleSource'
import { Popup } from '../../pom/Popup'
import { test } from '../../setup/fixtures'
import { uiText, uiTextPart } from '../../setup/i18n'
import { applyProfile } from '../../setup/profile'

/**
 * Pasting an episode URL a source's manifest claims switches the search box to Parse, shows
 * the parsed season and imports its danmaku with a success toast. A link no
 * installed source claims (source removed, unmatched path, with a scheme or a
 * leading "www.") shows "no source can read this link" instead of searching. A
 * title with a dot and a slash that no source reads is searched as a title.
 */

const UNCLAIMED_URL = 'https://videos.example.com/search/?q=harbor'
const UNCLAIMED_WITHOUT_SCHEME = 'www.videos.example.com/search/?q=harbor'

test('url paste: detect URL → parse → download danmaku', async ({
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

  await popup.search.input.fill(EXAMPLE_EPISODE_URL)
  await expect(popup.search.parseButton).toBeVisible()
  await expect(popup.search.submitButton).toHaveCount(0)

  await popup.search.parseButton.click()

  // One-off action label; only this spec downloads from a parsed URL result.
  const downloadDanmaku = page.getByRole('button', {
    name: uiText('searchPage.parse.import'),
  })
  await expect(downloadDanmaku).toBeVisible()

  await downloadDanmaku.click()
  await popup.toast.expectSuccess(
    uiTextPart('searchPage.parse.alert.importSuccess')
  )
})

test('url paste: with its source removed, no source reads the link', async ({
  context,
  page,
  extensionId,
  da,
}) => {
  await applyProfile(context, da, {
    providers: { example: { enabled: true } },
  })
  const configs = await da.providerConfig.list()
  await da.providerConfig.set(
    configs.filter((config) => config.id !== 'example')
  )

  const popup = await Popup.open(page, extensionId)

  await popup.search.submit(EXAMPLE_EPISODE_URL)
  await expect(popup.search.noSourceNotice).toBeVisible()
  await expect(popup.search.parseButton).toBeDisabled()
})

test('url paste: a link on a path no manifest claims is not searched', async ({
  context,
  page,
  extensionId,
  da,
}) => {
  await applyProfile(context, da, {
    providers: { example: { enabled: true } },
  })

  const popup = await Popup.open(page, extensionId)

  await popup.search.submit(UNCLAIMED_URL)
  await expect(popup.search.noSourceNotice).toBeVisible()
  await expect(popup.search.parseButton).toBeDisabled()
  await expect(popup.search.resultCountSkeleton).toHaveCount(0)
})

test('url paste: an unclaimed link typed without a scheme is not searched', async ({
  context,
  page,
  extensionId,
  da,
}) => {
  await applyProfile(context, da, {
    providers: { example: { enabled: true } },
  })

  const popup = await Popup.open(page, extensionId)

  await popup.search.submit(UNCLAIMED_WITHOUT_SCHEME)
  await expect(popup.search.noSourceNotice).toBeVisible()
  await expect(popup.search.parseButton).toBeDisabled()
  await expect(popup.search.resultCountSkeleton).toHaveCount(0)
})

test('url paste: a title with a dot and a slash is searched as a title', async ({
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

  await popup.search.submit('Re.Zero/2')

  await expect(popup.search.seasonCard('example')).toBeVisible()
  await expect(popup.search.noSourceNotice).toHaveCount(0)
  await expect(popup.search.parseButton).toHaveCount(0)
})
