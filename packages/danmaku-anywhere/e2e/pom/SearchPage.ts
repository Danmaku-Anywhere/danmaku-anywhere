import { expect, type Locator, type Page } from '@playwright/test'

import { uiText } from '../setup/i18n'

const SELECTORS = {
  searchInput: '[data-testid="search-input"]',
  searchSubmit: '[data-testid="search-submit"]',
  parseSubmit: '[data-testid="parse-submit"]',
  seasonCardForProvider: (provider: string) =>
    `[data-testid^="season-card-${provider}-"]`,
  seasonCardAction: '[data-testid="season-card-action"]',
}

export class SearchPage {
  constructor(private readonly page: Page) {}

  get input(): Locator {
    return this.page.locator(SELECTORS.searchInput)
  }

  get submitButton(): Locator {
    return this.page.locator(SELECTORS.searchSubmit)
  }

  get parseButton(): Locator {
    return this.page.locator(SELECTORS.parseSubmit)
  }

  get noSourceNotice(): Locator {
    return this.page.getByTestId('parse-no-source')
  }

  get noProvidersNotice(): Locator {
    return this.page.getByTestId('search-no-providers')
  }

  // Named exactly like the popup's own settings button, so this is only
  // unambiguous on the in-page search tab.
  get settingsButton(): Locator {
    return this.page.getByRole('button', {
      name: uiText('searchPage.settings.title'),
    })
  }

  // Matched by tag: a sortable row carries the button role, not listitem.
  settingsSourceSwitch(name: string): Locator {
    return this.page
      .locator('[data-testid="dialog-content"] li')
      .filter({ hasText: name })
      .getByRole('switch')
  }

  manageSourcesButtons(): Locator {
    return this.page.getByRole('button', {
      name: uiText('searchPage.manageSources'),
    })
  }

  // Enter, not click: the autocomplete dropdown can intercept the submit
  // button when open.
  async submit(term: string): Promise<void> {
    await this.input.fill(term)
    await this.input.press('Enter')
  }

  async submitUrl(url: string): Promise<void> {
    await this.input.fill(url)
    await this.parseButton.click()
  }

  sourceChip(manifestId: string): Locator {
    return this.page.locator(`[data-testid="source-chip-${manifestId}"]`)
  }

  get overflowChip(): Locator {
    return this.page.locator('[data-testid="source-chip-overflow"]')
  }

  // `providerId` is the config id, e.g. 'example'.
  overflowMenuItem(providerId: string): Locator {
    return this.page.locator(
      `[data-testid="drilldown-menu-item-${providerId}"]`
    )
  }

  historyOption(text: string): Locator {
    return this.page.getByRole('option', { name: text })
  }

  seasonCards(provider: string): Locator {
    return this.page.locator(SELECTORS.seasonCardForProvider(provider))
  }

  async openResult(card: Locator): Promise<void> {
    await card.locator(SELECTORS.seasonCardAction).click()
  }

  seasonCard(provider: string): Locator {
    return this.page.locator(SELECTORS.seasonCardForProvider(provider)).first()
  }

  async openFirstResult(provider: string, timeout = 15_000): Promise<void> {
    const card = this.seasonCard(provider)
    await expect(card).toBeVisible({ timeout })
    await card.locator(SELECTORS.seasonCardAction).click()
  }

  get resultCountSkeleton(): Locator {
    return this.page.locator('[data-testid="search-result-count-skeleton"]')
  }

  get resultRowSkeleton(): Locator {
    return this.page.locator('[data-testid="season-result-skeleton"]').first()
  }

  get retryButton(): Locator {
    return this.page.locator('[data-testid="search-retry"]')
  }

  resultCount(count: number): Locator {
    return this.page.getByText(uiText('searchPage.resultsCount', { count }))
  }
}
