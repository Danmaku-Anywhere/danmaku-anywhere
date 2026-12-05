import { mockCatalog } from '../../network/catalog'
import { mockLoginProbes } from '../../network/loginProbes'
import { Popup } from '../../pom/Popup'
import { expect, test } from '../../setup/fixtures'
import { uiTextPart } from '../../setup/i18n'
import { applyProfile } from '../../setup/profile'

/**
 * Catalog import on the Sources page. A manifest the registry knows about but
 * the user has no config for shows up in the Catalog section. Import creates a
 * config and the source moves into Installed: success toast, the catalog row's
 * Import button is gone, the row appears in the installed list, and a config
 * referencing the manifest is persisted.
 */

const CATALOG_WITH_SAMPLE = ['dandanplay', 'example', 'sample']

test('catalog: refresh surfaces an uninstalled source and import installs it', async ({
  context,
  page,
  extensionId,
  da,
}) => {
  await applyProfile(context, da, {
    providers: {},
    network: [mockCatalog(CATALOG_WITH_SAMPLE), ...mockLoginProbes()],
  })

  const popup = await Popup.open(page, extensionId, '/providers')
  await popup.providers.refreshCatalog()

  // The catalog name localizes with the UI language (Sample Stream -> 样例影视).
  const sampleName = /Sample Stream|样例影视/
  await expect(popup.providers.importButton(sampleName)).toBeVisible()

  await popup.providers.import(sampleName)

  await popup.toast.expectSuccess(uiTextPart('providers.alert.created'))
  await expect(popup.providers.importButton(sampleName)).toBeHidden()
  await expect(popup.providers.row(sampleName)).toBeVisible()

  const configs = await da.providerConfig.list()
  expect(configs.some((config) => config.manifestId === 'sample')).toBe(true)
})
