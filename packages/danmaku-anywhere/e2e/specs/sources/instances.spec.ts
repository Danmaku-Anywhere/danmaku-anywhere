import type { ProviderConfig } from '../../../src/common/options/providerConfig/schema'
import { Popup } from '../../pom/Popup'
import { expect, test } from '../../setup/fixtures'
import { uiTextPart } from '../../setup/i18n'
import { applyProfile } from '../../setup/profile'

/**
 * Two configs sharing the DanDanPlay manifestId collapse into one Installed
 * group: the row shows an instance count, both instances are listed under it,
 * and collapsing the group hides both.
 */

const homeServer: ProviderConfig = {
  id: 'home-ddp',
  manifestId: 'dandanplay',
  name: 'Home NAS',
  enabled: true,
  configValues: {
    baseUrl: 'https://ddp.home.invalid',
    auth: { enabled: false, headers: [] },
  },
}

test('installed: multiple dandanplay configs group into instances', async ({
  context,
  page,
  extensionId,
  da,
}) => {
  await applyProfile(context, da, {
    providers: { dandanplay: { enabled: true } },
    customProviders: [homeServer],
  })

  await Popup.open(page, extensionId, '/providers')

  const rows = page.getByRole('listitem')
  const count = uiTextPart('providers.installed.instances', { count: 2 })
  const builtIn = rows.filter({
    hasText: uiTextPart('providers.installed.builtIn'),
  })
  const home = rows.filter({ hasText: 'Home NAS' })

  await expect(builtIn).toBeVisible()
  await expect(home).toBeVisible()

  await rows.filter({ hasText: count }).getByText(count).click()

  await expect(builtIn).toHaveCount(0)
  await expect(home).toHaveCount(0)
})
