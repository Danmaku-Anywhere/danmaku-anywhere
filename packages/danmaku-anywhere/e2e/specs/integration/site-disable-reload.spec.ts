import type { MountConfig } from '../../../src/common/options/mountConfig/schema'
import { IntegrationPage } from '../../pom/IntegrationPage'
import { Popup } from '../../pom/Popup'
import { expect, test } from '../../setup/fixtures'
import {
  FIXTURE_FIRST_TEXT,
  FIXTURE_SEEK_TIME_S,
  seedFixtureIntegration,
} from '../../setup/integration'

/**
 * Turning a site off with its switch on the popup's Sites page takes the
 * extension off pages that are already open for it, without the user
 * refreshing. Asserts the danmaku overlay and the floating button disappear
 * from the open tab, with the stored config's enabled flag as ground truth.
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
  await page.bringToFront()
  await integrationPage.open(`${ORIGIN}/watch/`, 'native-video.html')
  await da.mount.waitForMount(undefined, 15_000)
  await integrationPage.playVideo()
  await integrationPage.setVideoTime(FIXTURE_SEEK_TIME_S)
  await da.danmakuRender.waitForRendered(FIXTURE_FIRST_TEXT)
  await expect(integrationPage.danmuContainer()).toBeVisible()
  await expect(integrationPage.floatingButton()).toBeVisible()

  const popupPage = await context.newPage()
  const popup = await Popup.open(popupPage, extensionId, '/config')
  const enabledSwitch = popup.config.row('da-e2e').getByRole('switch')
  await expect(enabledSwitch).toBeChecked()

  await enabledSwitch.click()

  await expect(enabledSwitch).not.toBeChecked()
  await expect
    .poll(async () => {
      const raw = (await da.storage.get('sync', 'mountConfig')) as
        | { data: MountConfig[] }
        | undefined
      return raw?.data.map((config) => config.enabled)
    })
    .toEqual([false])
  await expect(integrationPage.danmuContainer()).toBeHidden({
    timeout: 10_000,
  })
  await expect(integrationPage.floatingButton()).toBeHidden()
})
