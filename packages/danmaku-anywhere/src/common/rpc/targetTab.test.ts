import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  type FakePlatform,
  installFakePlatform,
} from '@/tests/platform/createFakePlatform'
import { createFakeTab } from '@/tests/platform/createFakeTab'
import { createFakeTabsApi } from '@/tests/platform/createFakeTabsApi'
import { tabSender } from './sender'
import {
  buildDetachedPopupUrl,
  findTargetTab,
  getTargetTabId,
  readTargetTabId,
  resolveTargetTab,
} from './targetTab'

/**
 * Which tab the popup talks to. The action popup targets the active tab of the
 * current window; a popup page opened in its own window or tab is the active
 * tab itself there, so it targets the tab id it was opened with. Asserts the
 * id round-trips through the detached popup URL along with the route, and
 * that tab RPCs from such a page reach that tab rather than the page itself.
 */

let fake: FakePlatform

beforeEach(() => {
  fake = installFakePlatform({
    tabs: createFakeTabsApi([
      createFakeTab({ id: 1, url: 'https://video.example/watch' }),
      createFakeTab({ id: 2, url: 'https://other.example/', active: true }),
      createFakeTab({
        id: 3,
        windowId: 2,
        url: 'https://elsewhere.example/',
        active: true,
      }),
    ]),
  })
})

afterEach(() => {
  vi.unstubAllGlobals()
})

const VIDEO_TAB = 1
const ACTIVE_TAB = 2

function stubLocation(href: string) {
  vi.stubGlobal('location', new URL(href))
}

function stubPopupLocation(query: string) {
  stubLocation(fake.runtime.getURL(`pages/popup.html${query}#/mount`))
}

describe('readTargetTabId', () => {
  it('reads a tab id', () => {
    expect(readTargetTabId('?detached=1&tabId=42')).toBe(42)
  })

  it.each(['', '?detached=1', '?tabId=', '?tabId=abc', '?tabId=-1'])(
    'ignores %j',
    (search) => {
      expect(readTargetTabId(search)).toBeUndefined()
    }
  )
})

describe('buildDetachedPopupUrl', () => {
  it('keeps the route and the originating tab', () => {
    const url = new URL(buildDetachedPopupUrl('/search?q=frieren', 7))

    expect(url.searchParams.get('detached')).toBe('1')
    expect(readTargetTabId(url.search)).toBe(7)
    expect(url.hash).toBe('#/search?q=frieren')
  })

  it('omits the tab id when there is none', () => {
    const url = new URL(buildDetachedPopupUrl('import'))

    expect(url.search).toBe('?detached=1')
    expect(url.hash).toBe('#/import')
  })
})

describe('target tab resolution', () => {
  it('uses the given tab even when another tab is active', async () => {
    expect((await findTargetTab(VIDEO_TAB))?.url).toBe(
      'https://video.example/watch'
    )
  })

  it('falls back to the active tab of the current window without a tab id', async () => {
    expect((await findTargetTab(undefined))?.id).toBe(ACTIVE_TAB)
  })

  it('finds nothing when the originating tab is gone', async () => {
    expect(await findTargetTab(9999)).toBeUndefined()
  })

  it('targets the originating tab from a detached popup page', async () => {
    stubPopupLocation(`?detached=1&tabId=${VIDEO_TAB}`)

    expect((await resolveTargetTab())?.id).toBe(VIDEO_TAB)
  })

  it('ignores a tabId parameter on a page outside the extension', async () => {
    stubLocation(`https://video.example/watch?tabId=${VIDEO_TAB}`)

    expect(getTargetTabId()).toBeUndefined()
    expect((await resolveTargetTab())?.id).toBe(ACTIVE_TAB)
  })

  it('sends tab RPCs from a detached popup page to the originating tab', async () => {
    stubPopupLocation(`?detached=1&tabId=${VIDEO_TAB}`)

    await tabSender({ method: 'ping', input: undefined })

    expect(fake.tabs.sent).toEqual([
      { tabId: VIDEO_TAB, message: { method: 'ping', input: undefined } },
    ])
  })
})
