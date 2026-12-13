import { fakeBrowser } from '@webext-core/fake-browser'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { IconService } from '@/background/services/IconService'
import { EXTENSION_VERSION } from '@/common/constants'
import { UPGRADE_RUN_KEY } from '@/common/options/upgrade/upgradeRun'
import {
  createFakeTabsApi,
  type FakeTabsApi,
} from '@/tests/platform/createFakeTabsApi'
import { UpgradeFailureBadge } from './UpgradeFailureBadge'

// lint-specs-allow-unused-mock: IconService, imported through the alias, checks isServiceWorker when constructed
vi.mock('@/common/utils/utils', async (importOriginal) => {
  return {
    ...(await importOriginal<object>()),
    isServiceWorker: () => true,
  }
})

// lint-specs-allow-unused-mock: IconService draws the mounted icon with OffscreenCanvas, which the test environment lacks
vi.mock('@/background/services/mountedIcon', () => {
  return { drawMountedIcon: async () => ({}) }
})

/**
 * UpgradeFailureBadge puts a badge on the toolbar icon, globally and on every
 * open tab, while this build has a failed options upgrade recorded, including
 * one recorded before the worker started. It clears the badge when an upgrade
 * succeeds and removes the record, and ignores a failure from an earlier
 * build. While it shows, IconService leaves per-tab badge text
 * alone, since that would hide the global badge on the tab.
 */

const failedRun = {
  status: 'failed',
  build: EXTENSION_VERSION,
  attempts: 1,
  failedAt: 0,
  message: 'IO error',
}

function watchBadges() {
  const texts = new Map<number | 'global', string>()
  vi.spyOn(fakeBrowser.action, 'setBadgeText').mockImplementation(
    async ({ text, tabId }) => {
      texts.set(tabId ?? 'global', text ?? '')
    }
  )
  vi.spyOn(fakeBrowser.action, 'setBadgeBackgroundColor').mockResolvedValue(
    undefined
  )
  vi.spyOn(fakeBrowser.action, 'setIcon').mockResolvedValue(undefined)
  return texts
}

let tabs: FakeTabsApi

beforeEach(() => {
  tabs = createFakeTabsApi()
})

async function openTab(): Promise<number> {
  const tab = await tabs.create({ url: 'https://example.com' })
  if (tab.id === undefined) {
    throw new Error('the fake tab has no id')
  }
  return tab.id
}

describe('UpgradeFailureBadge', () => {
  it('shows a badge for a failure recorded before the worker started', async () => {
    await fakeBrowser.storage.local.set({ [UPGRADE_RUN_KEY]: failedRun })
    const tabId = await openTab()
    const texts = watchBadges()

    new UpgradeFailureBadge(tabs).setup()

    await vi.waitFor(() => {
      expect([texts.get('global'), texts.get(tabId)]).toEqual(['!', '!'])
    })
  })

  it('shows the badge when a run fails and clears it once an upgrade succeeds', async () => {
    const tabId = await openTab()
    const texts = watchBadges()
    new UpgradeFailureBadge(tabs).setup()

    await fakeBrowser.storage.local.set({ [UPGRADE_RUN_KEY]: failedRun })
    await vi.waitFor(() => {
      expect([texts.get('global'), texts.get(tabId)]).toEqual(['!', '!'])
    })

    await fakeBrowser.storage.local.remove(UPGRADE_RUN_KEY)
    await vi.waitFor(() => {
      expect([texts.get('global'), texts.get(tabId)]).toEqual(['', ''])
    })
  })

  it('shows no badge for a failure from an earlier build', async () => {
    await fakeBrowser.storage.local.set({
      [UPGRADE_RUN_KEY]: { ...failedRun, build: '0.0.1' },
    })
    const badge = new UpgradeFailureBadge(tabs)
    watchBadges()

    badge.setup()
    await new Promise((resolve) => setTimeout(resolve, 20))

    expect(badge.isShowing()).toBe(false)
  })

  it('shows the badge once a run of this build goes stale', async () => {
    const fiveMinutes = 5 * 60_000
    await fakeBrowser.storage.local.set({
      [UPGRADE_RUN_KEY]: {
        status: 'running',
        build: EXTENSION_VERSION,
        attempts: 1,
        startedAt: Date.now() - fiveMinutes + 100,
      },
    })
    const texts = watchBadges()
    const badge = new UpgradeFailureBadge(tabs)

    badge.setup()
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(badge.isShowing()).toBe(false)

    await vi.waitFor(() => {
      expect(texts.get('global')).toBe('!')
    })
  })

  it('keeps a mounted tab from clearing it', async () => {
    await fakeBrowser.storage.local.set({ [UPGRADE_RUN_KEY]: failedRun })
    const tabId = await openTab()
    const texts = watchBadges()
    const badge = new UpgradeFailureBadge(tabs)
    badge.setup()
    await vi.waitFor(() => {
      expect(badge.isShowing()).toBe(true)
    })

    await new IconService(badge).setActive(tabId)

    expect(texts.get(tabId)).toBe('!')
  })
})
