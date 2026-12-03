import type { MountConfig } from '../../../src/common/options/mountConfig/schema'
import { IntegrationPage } from '../../pom/IntegrationPage'
import { Popup } from '../../pom/Popup'
import { expect, test } from '../../setup/fixtures'
import { seedFixtureIntegration } from '../../setup/integration'

/**
 * Turning a site off with its switch on the popup's Sites page takes the
 * extension off pages that are already open for it, without the user
 * refreshing. Asserts the in-page floating button disappears from the open
 * tab, with the stored config's enabled flag as ground truth.
 */

const ORIGIN = 'https://da-test.invalid'
const MOUNT_PATTERN = `${ORIGIN}/*`

test('turning a site off from the popup removes the in-page UI from its open tab', async ({
  context,
  page,
  extensionId,
  da,
}) => {
  await seedFixtureIntegration(context, da, [MOUNT_PATTERN])

  const integrationPage = new IntegrationPage(page)
  await integrationPage.open(`${ORIGIN}/watch/`, 'native-video.html')
  await expect(integrationPage.floatingButton()).toBeVisible({
    timeout: 10_000,
  })

  const popupPage = await context.newPage()
  const popup = await Popup.open(popupPage, extensionId, '/config')
  const enabledSwitch = popup.config.enabledSwitch('da-e2e')
  await expect(enabledSwitch).toBeChecked()

  await enabledSwitch.uncheck()

  await expect(enabledSwitch).not.toBeChecked()
  await expect
    .poll(async () => {
      const raw = (await da.storage.get('sync', 'mountConfig')) as
        | { data: MountConfig[] }
        | undefined
      return raw?.data.map((config) => config.enabled)
    })
    .toEqual([false])
  await expect(integrationPage.floatingButton()).toBeHidden({
    timeout: 10_000,
  })
})
