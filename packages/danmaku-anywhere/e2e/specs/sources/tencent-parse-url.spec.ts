import { expect } from '@playwright/test'
import { mockTencent, tencentFixtures } from '../../network/tencent'
import { Popup } from '../../pom/Popup'
import { test } from '../../setup/fixtures'
import { loadJsonFixture } from '../../setup/fixturesLoader'
import { uiText, uiTextPart } from '../../setup/i18n'
import { applyProfile } from '../../setup/profile'

/**
 * Pasting a Tencent Video episode URL switches the search box to Parse, shows
 * the parsed season and imports its danmaku with a success toast. A link no
 * installed source claims (source removed, unmatched path, with a scheme or a
 * leading "www.") shows "no source can read this link" instead of searching. A
 * title with a dot and a slash that no source reads is searched as a title.
 */

const EPISODE_URL = 'https://v.qq.com/x/cover/mzc00200qkxg2td/vid_1.html'
const UNCLAIMED_URL = 'https://v.qq.com/x/search/?q=frieren'
const UNCLAIMED_WITHOUT_SCHEME = 'www.qq.com/x/search/?q=frieren'

test('tencent url paste: detect URL → parse → download danmaku', async ({
  context,
  page,
  extensionId,
  da,
}) => {
  await applyProfile(context, da, {
    providers: { tencent: { enabled: true } },
    network: mockTencent(
      tencentFixtures({ details: loadJsonFixture('tencent-details.json') })
    ),
  })

  const popup = await Popup.open(page, extensionId)

  await popup.search.input.fill(EPISODE_URL)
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

test('tencent url paste: with Tencent removed, no source reads the link', async ({
  context,
  page,
  extensionId,
  da,
}) => {
  await applyProfile(context, da, {
    providers: { tencent: { enabled: true } },
  })
  const configs = await da.providerConfig.list()
  await da.providerConfig.set(
    configs.filter((config) => config.id !== 'tencent')
  )

  const popup = await Popup.open(page, extensionId)

  await popup.search.submit(EPISODE_URL)
  await expect(popup.search.noSourceNotice).toBeVisible()
  await expect(popup.search.parseButton).toBeDisabled()
})

test('tencent url paste: a link on a path no manifest claims is not searched', async ({
  context,
  page,
  extensionId,
  da,
}) => {
  await applyProfile(context, da, {
    providers: { tencent: { enabled: true } },
  })

  const popup = await Popup.open(page, extensionId)

  await popup.search.submit(UNCLAIMED_URL)
  await expect(popup.search.noSourceNotice).toBeVisible()
  await expect(popup.search.parseButton).toBeDisabled()
  await expect(popup.search.resultCountSkeleton).toHaveCount(0)
})

test('tencent url paste: an unclaimed link typed without a scheme is not searched', async ({
  context,
  page,
  extensionId,
  da,
}) => {
  await applyProfile(context, da, {
    providers: { tencent: { enabled: true } },
  })

  const popup = await Popup.open(page, extensionId)

  await popup.search.submit(UNCLAIMED_WITHOUT_SCHEME)
  await expect(popup.search.noSourceNotice).toBeVisible()
  await expect(popup.search.parseButton).toBeDisabled()
  await expect(popup.search.resultCountSkeleton).toHaveCount(0)
})

test('tencent url paste: a title with a dot and a slash is searched as a title', async ({
  context,
  page,
  extensionId,
  da,
}) => {
  await applyProfile(context, da, {
    providers: { tencent: { enabled: true } },
    network: mockTencent(tencentFixtures()),
  })

  const popup = await Popup.open(page, extensionId)

  await popup.search.submit('Re.Zero/2')

  await expect(popup.search.seasonCard('Tencent')).toBeVisible()
  await expect(popup.search.noSourceNotice).toHaveCount(0)
  await expect(popup.search.parseButton).toHaveCount(0)
})
