import { Language } from '../../../src/common/localization/language'
import { manifestDisplayName, SHIPPED_BUILTIN_IDS } from '../../network/catalog'
import { mockLoginProbes } from '../../network/loginProbes'
import { Popup } from '../../pom/Popup'
import { expect, test } from '../../setup/fixtures'

/**
 * Fresh-install smoke. Asserts the SW registers, onInstalled seeds default
 * extensionOptions, and the preloaded provider configs are seeded after
 * the manifest catalog loads with names derived from the manifest (so they
 * localize): the default UI language is Chinese, so the seeded names are the
 * manifests' zh strings, not hardcoded English. Then opens the popup providers
 * list and asserts those localized names render. No console errors.
 *
 * A runtime.reload() variant was dropped: under --load-extension, the
 * extension does not respawn after reload, so the case isn't exercisable.
 */

const LOCALIZED_NAMES_BY_ID: Record<string, string> = Object.fromEntries(
  SHIPPED_BUILTIN_IDS.map((id) => [id, manifestDisplayName(id, Language.zh)])
)

test(
  'fresh install: default options seeded, no console errors',
  {
    tag: '@smoke',
  },
  async ({ context, page, extensionId, da }) => {
    // Chrome extension IDs are a 32-char base-16 alphabet of a-p.
    expect(extensionId).toMatch(/^[a-p]{32}$/)

    const options = await da.extensionOptions.get()
    expect(options.enabled).toBe(true)
    expect(options.hotkeys).toBeTruthy()
    expect(options.theme).toBeTruthy()

    // Seeding happens after the catalog loads (a network round-trip), so poll
    // until the preloaded set lands rather than reading once.
    await expect
      .poll(async () => {
        const providers = await da.providerConfig.list()
        return providers.map((p) => p.id).sort()
      })
      .toEqual([...SHIPPED_BUILTIN_IDS].sort())

    const providers = await da.providerConfig.list()
    for (const provider of providers) {
      expect(provider.name).toBe(LOCALIZED_NAMES_BY_ID[provider.id])
    }

    // The providers list runs each configured provider's connectivity probe on
    // render; mock them so network strict-mode and the console gate stay clean.
    for (const m of mockLoginProbes()) {
      await context.route(m.pattern, m.respond)
    }

    const popup = await Popup.open(page, extensionId, '/providers')
    for (const id of SHIPPED_BUILTIN_IDS) {
      await expect(
        popup.providers.row(LOCALIZED_NAMES_BY_ID[id]).first()
      ).toBeVisible()
    }
  }
)
