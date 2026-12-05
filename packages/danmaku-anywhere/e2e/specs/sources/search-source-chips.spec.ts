import { expect } from '@playwright/test'
import { Language } from '../../../src/common/localization/language'
import type { ProviderConfig } from '../../../src/common/options/providerConfig/schema'
import { mockDandanplay, mockDandanplayCustom } from '../../network/dandanplay'
import { mockTencent, tencentFixtures } from '../../network/tencent'
import { Popup } from '../../pom/Popup'
import { test } from '../../setup/fixtures'
import { loadJsonFixture } from '../../setup/fixturesLoader'
import { applyProfile } from '../../setup/profile'

/**
 * Source filter chip selection survives navigation into season details and
 * back: picking the Tencent chip then returning keeps Tencent active rather
 * than resetting to the first provider. Also covers chip overflow at a narrow
 * width: providers that don't fit collapse into a +N chip whose menu activates
 * the hidden source and swaps it into the visible row. A self-hosted
 * DanDanPlay named like the built-in gets its host on its chip so the two
 * chips can be told apart.
 */

test('source chips: selection persists across season details navigation', async ({
  context,
  page,
  extensionId,
  da,
}) => {
  await applyProfile(context, da, {
    providers: {
      dandanplay: { enabled: true },
      tencent: { enabled: true },
    },
    network: [
      mockDandanplay({
        search: loadJsonFixture('ddp-search.json'),
        bangumi: loadJsonFixture('ddp-bangumi.json'),
        comments: loadJsonFixture('ddp-comments.json'),
      }),
      ...mockTencent(tencentFixtures()),
    ],
  })

  const popup = await Popup.open(page, extensionId)
  await popup.search.submit('frieren')

  await expect(popup.search.seasonCard('DanDanPlay')).toBeVisible()

  await popup.search.sourceChip('Tencent').click()
  await expect(popup.search.sourceChip('Tencent')).toHaveAttribute(
    'aria-pressed',
    'true'
  )
  await popup.search.openFirstResult('Tencent')
  await expect(page).toHaveURL(/#\/search\/season$/)

  await page.goBack()
  await expect(page).toHaveURL(/#\/search$/)

  await expect(popup.search.sourceChip('Tencent')).toHaveAttribute(
    'aria-pressed',
    'true'
  )
  await expect(popup.search.seasonCard('Tencent')).toBeVisible()
})

test('source chips: overflow collapses into a +N menu that activates hidden sources', async ({
  context,
  page,
  extensionId,
  da,
}) => {
  await page.setViewportSize({ width: 240, height: 640 })

  await applyProfile(context, da, {
    providers: {
      dandanplay: { enabled: true },
      tencent: { enabled: true },
    },
    network: [
      mockDandanplay({
        search: loadJsonFixture('ddp-search.json'),
        bangumi: loadJsonFixture('ddp-bangumi.json'),
        comments: loadJsonFixture('ddp-comments.json'),
      }),
      ...mockTencent(tencentFixtures()),
    ],
  })

  const popup = await Popup.open(page, extensionId, '/search', {
    detached: true,
  })
  await popup.search.submit('frieren')

  await expect(popup.search.seasonCard('DanDanPlay')).toBeVisible()
  await expect(popup.search.overflowChip).toBeVisible()

  await popup.search.overflowChip.click()
  await popup.search.overflowMenuItem('tencent').click()

  await expect(popup.search.sourceChip('Tencent')).toHaveAttribute(
    'aria-pressed',
    'true'
  )
  await expect(popup.search.seasonCard('Tencent')).toBeVisible()
})

test('source chips: a self-hosted DanDanPlay named like the built-in shows its host', async ({
  context,
  page,
  extensionId,
  da,
}) => {
  const selfHosted: ProviderConfig = {
    id: 'home-ddp',
    manifestId: 'dandanplay',
    name: 'DanDanPlay',
    enabled: true,
    configValues: {
      baseUrl: 'https://ddp.home.invalid',
      auth: { enabled: false, headers: [] },
    },
  }

  await applyProfile(context, da, {
    providers: { dandanplay: { enabled: true } },
    customProviders: [selfHosted],
    extensionOptions: { lang: Language.en },
    network: [
      mockDandanplay({
        search: loadJsonFixture('ddp-search.json'),
        bangumi: loadJsonFixture('ddp-bangumi.json'),
        comments: loadJsonFixture('ddp-comments.json'),
      }),
      ...mockDandanplayCustom({
        baseUrl: 'https://ddp.home.invalid',
        search: loadJsonFixture('ddp-compat-search.json'),
        bangumi: loadJsonFixture('ddp-compat-bangumi.json'),
        comments: loadJsonFixture('ddp-compat-comments.json'),
      }),
    ],
  })

  const popup = await Popup.open(page, extensionId)
  await popup.search.submit('frieren')

  const chips = popup.search.sourceChip('DanDanPlay')
  await expect(chips).toHaveCount(2)
  await expect(chips.nth(0)).toHaveText(/^DanDanPlay(?! \()/)
  await expect(chips.nth(1)).toHaveText(/^DanDanPlay \(ddp\.home\.invalid\)/)
})
