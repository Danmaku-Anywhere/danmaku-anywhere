import { AppBarPage } from '../../pom/AppBarPage'
import { expect, test } from '../../setup/fixtures'

/**
 * The dashboard page boots the same app as the popup from its own HTML entry.
 * Asserts the app bar renders there, which an error-boundary screen would not
 * show. No source-specific behavior is exercised here.
 */

test('dashboard page renders the app', async ({ page, extensionId }) => {
  await page.goto(`chrome-extension://${extensionId}/pages/dashboard.html`)

  await expect(new AppBarPage(page).themeToggle()).toBeVisible()
})
