import type { Locator, Page } from '@playwright/test'

import { uiText } from '../setup/i18n'

export class OptionsPage {
  constructor(private readonly page: Page) {}

  // A sub-page is drawn over the settings list, which stays mounted, so the
  // last toolbar is the one on top.
  toolbar(): Locator {
    return this.page.getByRole('banner').last()
  }

  title(name: RegExp): Locator {
    return this.toolbar().getByText(name)
  }

  backButton(): Locator {
    return this.toolbar().getByRole('button', { name: uiText('common.back') })
  }

  menuRow(name: string | RegExp): Locator {
    return this.page.getByRole('button', { name })
  }

  async openSubPage(name: string | RegExp): Promise<void> {
    await this.menuRow(name).click()
  }

  // Pass an anchored pattern (`uiText`) so a row's caption leaf is selected
  // rather than its enclosing button, whose text also contains the title.
  subtitle(text: RegExp): Locator {
    return this.page.getByText(text)
  }

  select(name: RegExp): Locator {
    return this.page.getByRole('combobox', { name })
  }

  async choose(name: RegExp, option: RegExp): Promise<void> {
    await this.select(name).click()
    await this.page.getByRole('option', { name: option }).click()
  }

  // Player page renders its toggles in settingConfigs.player order:
  // index 0 is "Show skip button", index 1 is "Show danmaku density".
  // The switches carry no accessible label, so positional lookup is the
  // stable handle.
  toggle(index: number): Locator {
    return this.page.locator('input[type="checkbox"]').nth(index)
  }
}
