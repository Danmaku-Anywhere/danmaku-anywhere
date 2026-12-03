import { Popup } from '../../pom/Popup'
import { expect, test } from '../../setup/fixtures'
import { uiText, uiTextPart } from '../../setup/i18n'
import { applyProfile } from '../../setup/profile'

/**
 * The built-in AI provider has nothing to configure, so its row says so and
 * clicking it does not open an editor. Asserts the row hint and that the
 * provider list stays on screen.
 */

test('the built-in AI provider row is not editable', async ({
  context,
  page,
  extensionId,
  da,
}) => {
  await applyProfile(context, da, {})

  await Popup.open(page, extensionId, '/ai-providers')
  const row = page.getByText(uiText('ai.builtInName'))
  await expect(row).toBeVisible()

  await row.click()

  await expect(page.getByText(uiText('ai.editProvider'))).toBeHidden()
  await expect(row).toBeVisible()
  await expect(page.getByText(uiTextPart('ai.builtInHint'))).toBeVisible()
})
