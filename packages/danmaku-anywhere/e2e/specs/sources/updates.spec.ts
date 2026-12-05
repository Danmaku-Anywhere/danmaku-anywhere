import {
  manifestStoreSeed,
  manifestVersion,
  mockCatalog,
  type StoredManifests,
} from '../../network/catalog'
import { Popup } from '../../pom/Popup'
import { expect, test } from '../../setup/fixtures'
import { uiTextPart } from '../../setup/i18n'
import { applyProfile } from '../../setup/profile'

/**
 * Update flow on the Sources page. For an installed source, a stored manifest
 * behind the catalog surfaces in the Updates available section as vOld -> vNew
 * and Update applies it. For an uninstalled (catalog-only) source, the newer
 * version is not prompted as an update: a Refresh applies it in place so the
 * Catalog row shows the latest, ready to import.
 */

const BUMPED = '9.9.9'

test('updates: a stale installed source surfaces and applying it clears the row', async ({
  context,
  page,
  extensionId,
  da,
}) => {
  const current = manifestVersion('example')

  await applyProfile(context, da, {
    providers: { example: {} },
    rawStorage: [
      { area: 'local', key: 'manifests', value: manifestStoreSeed() },
    ],
    network: [mockCatalog(undefined, { example: BUMPED })],
  })

  const popup = await Popup.open(page, extensionId, '/providers')

  await expect(page.getByText(`v${current} → v${BUMPED}`)).toBeVisible()

  await popup.providers.update()

  await expect(page.getByText(`v${current} → v${BUMPED}`)).toBeHidden()

  const stored = (await da.storage.get('local', 'manifests')) as StoredManifests
  expect(stored.example.manifest.version).toBe(BUMPED)
})

test.describe('catalog-only source', () => {
  // sample is not a built-in, so it never gets a config: a catalog-only source.
  // It is not bundled either, so the boot catalog must already serve it.
  const ids = ['dandanplay', 'example', 'sample']
  test.use({ catalogMock: mockCatalog(ids) })

  test('updates: an uninstalled catalog source updates in place on refresh, not as a prompt', async ({
    context,
    page,
    extensionId,
    da,
  }) => {
    // Built-ins disabled so no login probe fires.
    await applyProfile(context, da, {
      providers: {},
      rawStorage: [
        { area: 'local', key: 'manifests', value: manifestStoreSeed({}, ids) },
      ],
      network: [mockCatalog(ids, { sample: BUMPED })],
    })

    const popup = await Popup.open(page, extensionId, '/providers')

    // The catalog name localizes with the UI language (Sample Stream -> 样例影视).
    const sampleName = /Sample Stream|样例影视/

    await expect(popup.providers.catalogRow(sampleName)).toContainText(
      `v${manifestVersion('sample')}`
    )
    await expect(
      page.getByText(uiTextPart('providers.updates.title'))
    ).toBeHidden()

    await popup.providers.refreshCatalog()

    await expect(popup.providers.catalogRow(sampleName)).toContainText(
      `v${BUMPED}`
    )
    await expect(popup.providers.importButton(sampleName)).toBeVisible()
    await expect(
      page.getByText(uiTextPart('providers.updates.title'))
    ).toBeHidden()

    const stored = (await da.storage.get(
      'local',
      'manifests'
    )) as StoredManifests
    expect(stored.sample.manifest.version).toBe(BUMPED)
  })
})
