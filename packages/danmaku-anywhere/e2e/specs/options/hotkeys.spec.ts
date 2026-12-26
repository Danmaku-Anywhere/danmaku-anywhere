import { Popup } from '../../pom/Popup'
import { expect, test } from '../../setup/fixtures'
import { uiText } from '../../setup/i18n'
import { applyProfile } from '../../setup/profile'

/**
 * Recording a shortcut on the hotkeys page and putting the defaults back.
 * Presses Shift+1, which types "!", for the first shortcut. Asserts that the
 * page shows the keys that were pressed, that Reset shows the default again,
 * and the stored shortcut after each step.
 */

test('records the pressed keys and resets to the defaults', async ({
  context,
  page,
  extensionId,
  da,
}) => {
  await context.route('**/auth/get-session*', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: 'null',
    })
  )
  await applyProfile(context, da, {})
  await Popup.open(page, extensionId, '/options/hotkeys')
  const shortcut = page
    .getByText(uiText('optionsPage.hotkeys.toggleEnableDanmaku'))
    .locator('..')
    .getByRole('button')
    .first()
  await expect(shortcut).toHaveText(/B$/)

  await shortcut.click()
  await page.keyboard.press('Shift+Digit1')
  await expect(shortcut).toHaveText(/1$/)
  const recorded = await da.extensionOptions.get()
  expect(recorded.hotkeys.toggleEnableDanmaku.key).toBe('shift+1')

  await page.getByRole('button', { name: uiText('common.reset') }).click()
  await expect(shortcut).toHaveText(/B$/)
  const reset = await da.extensionOptions.get()
  expect(reset.hotkeys.toggleEnableDanmaku.key).toBe('shift+b')
})
