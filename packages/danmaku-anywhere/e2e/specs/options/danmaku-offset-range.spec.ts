import type { BrowserContext } from '@playwright/test'
import { Language } from '../../../src/common/localization/language'
import { Popup } from '../../pom/Popup'
import { expect, test } from '../../setup/fixtures'
import { uiText } from '../../setup/i18n'

/**
 * The Time Offset scrubber on the popup's danmaku style page takes offsets of
 * several minutes. Typing 300000 ms keeps the whole value: the scrubber shows
 * it as +5:00 and the danmaku options store 300000.
 */

function storedOffset(context: BrowserContext) {
  const [sw] = context.serviceWorkers()
  return sw.evaluate(async () => {
    const value = await chrome.storage.sync.get('danmakuOptions')
    const options = value.danmakuOptions as
      | { data: { offset: number } }
      | undefined
    return options?.data.offset ?? 0
  })
}

test('the time offset accepts several minutes', async ({
  context,
  page,
  extensionId,
  da,
}) => {
  await da.extensionOptions.update({ lang: Language.en })
  await Popup.open(page, extensionId, '/styles')

  const offset = page.getByRole('textbox', {
    name: uiText('stylePage.offset'),
  })
  // The scrubber's wrapper takes the pointer, not the read-only input.
  await offset.locator('..').dblclick()
  await offset.fill('300000')
  await offset.press('Enter')

  await expect(offset).toHaveValue('+5:00')
  await expect.poll(() => storedOffset(context)).toBe(300000)
})
