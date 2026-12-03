import { expect, type Locator, type Page } from '@playwright/test'

import { uiText, uiTextPart } from '../setup/i18n'

// POM for the providers list (#/providers) and the generic provider config
// editor. Form fields are driven by the manifest's configSchema, so they are
// addressed by their schema-derived label (title) rather than a fixed testid.
export class ProvidersPage {
  constructor(private readonly page: Page) {}

  row(name: string | RegExp): Locator {
    return this.page.getByText(name, { exact: typeof name === 'string' })
  }

  async edit(name: string | RegExp): Promise<void> {
    await this.row(name).first().click()
  }

  // Stops before confirming; the caller confirms via `popup.dialog`.
  async deleteProvider(name: string | RegExp): Promise<void> {
    const installedRow = this.page
      .getByRole('listitem')
      .filter({ hasText: name })
    await installedRow.getByTestId('drilldown-menu-button').click()
    await this.page.getByTestId('drilldown-menu-item-delete').click()
  }

  filter(query: string): Promise<void> {
    return this.page
      .getByPlaceholder(uiText('providers.filter.placeholder'))
      .fill(query)
  }

  catalogRow(name: string | RegExp): Locator {
    return this.page.getByRole('listitem').filter({ hasText: name })
  }

  importButton(name: string | RegExp): Locator {
    return this.catalogRow(name).getByRole('button', {
      name: uiText('providers.catalog.import'),
    })
  }

  async import(name: string | RegExp): Promise<void> {
    await this.importButton(name).click()
  }

  async refreshCatalog(): Promise<void> {
    await this.page
      .getByRole('button', { name: uiText('common.refresh') })
      .click()
  }

  updateButton(): Locator {
    return this.page.getByRole('button', {
      name: uiText('providers.updates.update'),
    })
  }

  async update(): Promise<void> {
    await this.updateButton().click()
  }

  updatingButton(): Locator {
    return this.page.getByRole('button', {
      name: uiText('providers.updates.updating'),
    })
  }

  retryButton(): Locator {
    return this.page.getByRole('button', { name: uiText('common.retry') })
  }

  updateFailedLabel(): Locator {
    return this.page.getByText(uiText('providers.updates.failed'))
  }

  installedHeading(count: number): Locator {
    return this.page.getByText(
      new RegExp(
        `^(?:${uiTextPart('providers.installed.title').source}) \\(${count}\\)$`
      )
    )
  }

  // Installed rows are cards with no list semantics, so a row is the innermost
  // element holding both its name and a switch.
  enabledSwitch(name: string | RegExp): Locator {
    const toggle = this.page.getByRole('switch')
    return this.page
      .locator('*', { has: this.page.getByText(name, { exact: true }) })
      .filter({ has: toggle })
      .last()
      .getByRole('switch')
  }

  // Scoped to rows because the app bar carries its own switch.
  switches(options: { checked?: boolean } = {}): Locator {
    return this.page.getByRole('listitem').getByRole('switch', options)
  }

  checkedNeverLabel(): Locator {
    return this.page.getByText(uiTextPart('providers.catalog.checked.never'))
  }

  field(label: string | RegExp): Locator {
    return this.page.getByLabel(label)
  }

  nameField(): Locator {
    return this.page.getByLabel(uiTextPart('providers.editor.name'))
  }

  async expectFieldVisible(label: string | RegExp): Promise<void> {
    await expect(this.field(label)).toBeVisible()
  }

  async fillField(label: string | RegExp, value: string): Promise<void> {
    await this.field(label).fill(value)
  }

  async selectOption(
    label: string | RegExp,
    optionName: string | RegExp
  ): Promise<void> {
    await this.field(label).click()
    await this.page
      .getByRole('option', { name: optionName, exact: true })
      .click()
  }

  async addArrayItem(): Promise<void> {
    await this.page
      .locator('form')
      .getByRole('button', { name: uiText('providers.editor.addItem') })
      .click()
  }

  async save(): Promise<void> {
    await this.saveButton().click()
  }

  saveButton(): Locator {
    return this.page.getByRole('button', { name: uiText('common.save') })
  }

  async authorManifest(): Promise<void> {
    await this.page
      .getByRole('button', { name: uiText('common.add') })
      .first()
      .click()
    await this.page.getByTestId('drilldown-menu-item-author-manifest').click()
  }

  async addDanDanPlayProvider(): Promise<void> {
    await this.page
      .getByRole('button', { name: uiText('common.add') })
      .first()
      .click()
    await this.page.getByTestId('drilldown-menu-item-add-dandanplay').click()
  }

  manifestJsonField(): Locator {
    return this.page.getByLabel(uiTextPart('providers.editor.manifest.json'))
  }

  setManifestJson(value: string): Promise<void> {
    return this.manifestJsonField().fill(value)
  }

  manifestValid(): Locator {
    return this.page.getByText(uiTextPart('providers.editor.manifest.valid'))
  }

  manifestJsonError(): Locator {
    return this.page.getByText(
      uiTextPart('providers.editor.manifest.invalidJson')
    )
  }

  customChip(): Locator {
    return this.page.getByText(uiText('providers.installed.custom'))
  }
}
