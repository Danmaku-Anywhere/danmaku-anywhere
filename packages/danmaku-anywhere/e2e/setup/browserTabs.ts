import type { BrowserContext } from '@playwright/test'

export async function getWindowCount(context: BrowserContext): Promise<number> {
  const [sw] = context.serviceWorkers()
  const worker = sw ?? (await context.waitForEvent('serviceworker'))
  return worker.evaluate(() => chrome.windows.getAll().then((w) => w.length))
}

export async function getTabId(
  context: BrowserContext,
  urlPattern: string
): Promise<number> {
  const [sw] = context.serviceWorkers()
  const worker = sw ?? (await context.waitForEvent('serviceworker'))
  const tabId = await worker.evaluate(async (url) => {
    const [tab] = await chrome.tabs.query({ url })
    return tab?.id
  }, urlPattern)
  if (tabId === undefined) {
    throw new Error(`No tab matches ${urlPattern}`)
  }
  return tabId
}
