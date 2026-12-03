import { ContextMenuId } from '@/background/contextMenu/contextMenuId'
import { container } from '@/background/ioc'
import type { MountConfig } from '@/common/options/mountConfig/schema'
import { MountConfigService } from '@/common/options/mountConfig/service'
import { matchUrl } from '@/common/utils/matchUrl'
import { createTaskQueue } from '@/common/utils/taskQueue'

import { tryCatch } from '@/common/utils/tryCatch'

export const matchedConfigByTabId = new Map<number, MountConfig>()

const q = createTaskQueue()

const baseRebuildDynamicMenus = async (tabId: number, url: string) => {
  await tryCatch(async () =>
    chrome.contextMenus.remove(ContextMenuId.ADD_CONFIG)
  )
  await tryCatch(async () =>
    chrome.contextMenus.remove(ContextMenuId.TOGGLE_CONFIG)
  )

  const mountConfigService = container.get(MountConfigService)
  const configs = await mountConfigService.getAll()

  const matched = findMatchingConfig(configs, url)

  const title = chrome.i18n.getMessage('menuEnableOnSite')
  const shared = {
    type: 'checkbox',
    title,
    contexts: ['page'],
    documentUrlPatterns: ['http://*/*', 'https://*/*'],
  } satisfies chrome.contextMenus.CreateProperties

  if (matched) {
    matchedConfigByTabId.set(tabId, matched)
    chrome.contextMenus.create({
      ...shared,
      id: ContextMenuId.TOGGLE_CONFIG,
      checked: matched.enabled,
    })
  } else {
    matchedConfigByTabId.delete(tabId)
    chrome.contextMenus.create({
      ...shared,
      id: ContextMenuId.ADD_CONFIG,
      checked: false,
    })
  }
}

export const rebuildDynamicMenus = (tabId: number, url: string) =>
  q.run(() => baseRebuildDynamicMenus(tabId, url))

export async function rebuildDynamicMenusForActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
  if (tab?.id === undefined || !tab.url) {
    return
  }
  await rebuildDynamicMenus(tab.id, tab.url)
}

function findMatchingConfig(configs: MountConfig[], url: string) {
  const matching = configs.filter((config) =>
    config.patterns.some((p) => matchUrl(url, p))
  )
  return matching.find((config) => config.enabled) ?? matching[0]
}
