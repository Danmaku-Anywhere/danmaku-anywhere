import { expect, type Locator, type Page } from '@playwright/test'

import { uiText } from '../setup/i18n'

export class OptionsUpgradeScreen {
  constructor(private readonly page: Page) {}

  pending(): Locator {
    return this.page.getByTestId('options-upgrade-pending')
  }

  failed(): Locator {
    return this.page.getByTestId('options-upgrade-failed')
  }

  failedStore(key: string): Locator {
    return this.failed().locator(
      `[data-testid="options-upgrade-failed-store"][data-store="${key}"]`
    )
  }

  retryButton(): Locator {
    return this.failed().getByRole('button', { name: uiText('common.retry') })
  }

  async expectUpgraded(options: { timeout?: number } = {}): Promise<void> {
    await expect(this.page.getByTestId('popup-layout')).toBeVisible(options)
    await expect(this.pending()).toBeHidden(options)
    await expect(this.failed()).toBeHidden()
  }
}
