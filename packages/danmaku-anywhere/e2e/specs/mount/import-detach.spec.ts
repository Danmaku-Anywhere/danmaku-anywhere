import { ImportResultDialog } from '../../pom/ImportResultDialog'
import { Popup } from '../../pom/Popup'
import { expect, test } from '../../setup/fixtures'
import { loadTextFixture } from '../../setup/fixturesLoader'
import { uiText } from '../../setup/i18n'
import { applyProfile } from '../../setup/profile'

/**
 * The parts of the detach contract that the unit test for shouldDetachImport
 * can't exercise:
 *   1. When popup.html is open as a tab, clicking Import fires the local OS
 *      picker and does not spawn a chrome.windows.create popup.
 *   2. The standalone /import route renders its pickers, runs a full file
 *      import, and an already-open /mount popup picks up the new episode
 *      without a manual reload.
 */

test('popup opened as a tab runs the picker in place, no detach window', async ({
  context,
  page,
  extensionId,
  da,
}) => {
  await applyProfile(context, da, {})

  const popup = await Popup.open(page, extensionId, '/mount')

  const fileChooserPromise = page.waitForEvent('filechooser')
  const pageCountBefore = context.pages().length

  await popup.mount.openToolbarMenu('import')

  // The picker firing is the discriminating signal: the in-tab branch opens the
  // OS file chooser, the detach branch calls chrome.windows.create and never
  // does. So awaiting the chooser already proves no detach happened; the page
  // count then deterministically confirms no extra window, with no arbitrary
  // wait for an event that should never come.
  const chooser = await fileChooserPromise
  expect(chooser.isMultiple()).toBe(true)

  expect(context.pages()).toHaveLength(pageCountBefore)
})

test('an open /mount popup refreshes when the /import window writes', async ({
  context,
  page,
  extensionId,
  da,
}) => {
  await applyProfile(context, da, {})

  const popup = await Popup.open(page, extensionId, '/mount')

  const seasonCustom = popup.mount.treeItem('season-custom')
  await expect(seasonCustom).toBeHidden()

  const importTab = await context.newPage()
  await importTab.goto(
    `chrome-extension://${extensionId}/pages/popup.html?detached=1#/import`
  )
  await importTab.locator('#root').waitFor({ state: 'visible' })
  await expect(
    importTab.getByRole('button', { name: uiText('importPage.pickFiles') })
  ).toBeVisible()
  await expect(
    importTab.getByRole('button', { name: uiText('importPage.pickFolder') })
  ).toBeVisible()

  const fileInput = importTab.locator('input[type="file"][accept]')
  await fileInput.setInputFiles({
    name: 'cross-window.xml',
    mimeType: 'text/xml',
    buffer: Buffer.from(loadTextFixture('sample-danmaku.xml')),
  })

  const importResult = new ImportResultDialog(importTab)
  await importResult.confirm()
  await importResult.expectSuccess()

  const customs = await da.episode.listCustom()
  expect(customs).toHaveLength(1)

  await page.bringToFront()
  await expect(seasonCustom).toBeVisible({ timeout: 5_000 })
  await popup.mount.expandItem('season-custom')
  await expect(popup.mount.customEpisodeItem(customs[0].id)).toBeVisible()
})
