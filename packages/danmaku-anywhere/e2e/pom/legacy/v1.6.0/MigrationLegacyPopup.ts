import fs from 'node:fs/promises'
import type { BrowserContext, Locator, Page } from '@playwright/test'
import { expect } from '@playwright/test'

const TOAST_TIMEOUT = 5_000

export class MigrationLegacyPopup {
  private constructor(
    private readonly page: Page,
    private readonly extensionId: string
  ) {}

  static async open(
    context: BrowserContext,
    extensionId: string
  ): Promise<MigrationLegacyPopup> {
    const page = await context.newPage()
    await page.goto(`chrome-extension://${extensionId}/pages/popup.html`)
    await page.locator('#root').waitFor({ state: 'visible', timeout: 5_000 })
    return new MigrationLegacyPopup(page, extensionId)
  }

  async restoreBackup(jsonPath: string): Promise<void> {
    await this.navigateHash('/options/backup')
    await this.page
      .getByTestId('backup-restore-input')
      .setInputFiles(jsonPath)
    await this.page.getByTestId('dialog-confirm').click()
    await this.expectSuccessToast()
  }

  async exportBackup(): Promise<unknown> {
    await this.navigateHash('/options/backup')
    const button = this.page.getByTestId('backup-export-button')
    await waitForSlideIn(button)
    const download = this.page.waitForEvent('download')
    await button.click()
    const file = await (await download).path()
    return JSON.parse(await fs.readFile(file, 'utf8'))
  }

  async close(): Promise<void> {
    await this.page.close()
  }

  private async navigateHash(hash: string): Promise<void> {
    await this.page.goto(
      `chrome-extension://${this.extensionId}/pages/popup.html#${hash}`,
      { waitUntil: 'domcontentloaded' }
    )
  }

  private async expectSuccessToast(): Promise<void> {
    const toast = this.page.getByTestId('snackbar').first()
    await expect(toast).toBeVisible({ timeout: TOAST_TIMEOUT })
    const severity = await toast.getAttribute('data-severity')
    if (severity !== 'success') {
      throw new Error(
        `v1.6.0 surfaced a ${severity} toast: ${(await toast.textContent()) ?? '(no text)'}`
      )
    }
  }
}

// Options sub-pages slide in when they mount, and a click aimed while the
// button is still moving lands beside it.
async function waitForSlideIn(target: Locator): Promise<void> {
  await target.evaluate(async (element) => {
    const running: Animation[] = []
    for (let node: Element | null = element; node; node = node.parentElement) {
      running.push(...node.getAnimations())
    }
    await Promise.allSettled(running.map((animation) => animation.finished))
  })
}
