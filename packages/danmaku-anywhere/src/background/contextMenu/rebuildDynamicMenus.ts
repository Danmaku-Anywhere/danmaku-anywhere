import { ContextMenuId } from '@/background/contextMenu/contextMenuId'
import type { MountConfig } from '@/common/options/mountConfig/schema'
import type { MountConfigService } from '@/common/options/mountConfig/service'
import { matchUrl } from '@/common/utils/matchUrl'
import { createTaskQueue } from '@/common/utils/taskQueue'

import { tryCatch } from '@/common/utils/tryCatch'

const q = createTaskQueue()

async function rebuildForActiveTab(mountConfigService: MountConfigService) {
  await tryCatch(async () =>
    chrome.contextMenus.remove(ContextMenuId.TOGGLE_SITE)
  )

  const [tab] = await chrome.tabs.query({
    active: true,
    lastFocusedWindow: true,
  })
  const configs = await mountConfigService.getAll()
  const matched = tab?.url ? findMatchingConfig(configs, tab.url) : undefined

  chrome.contextMenus.create({
    id: ContextMenuId.TOGGLE_SITE,
    type: 'checkbox',
    title: chrome.i18n.getMessage('menuEnableOnSite'),
    checked: matched?.enabled ?? false,
    contexts: ['page'],
    documentUrlPatterns: ['http://*/*', 'https://*/*'],
  })
}

export function rebuildDynamicMenus(mountConfigService: MountConfigService) {
  return q.run(() => rebuildForActiveTab(mountConfigService))
}

export function findMatchingConfig(configs: MountConfig[], url: string) {
  const matching = configs.filter((config) =>
    config.patterns.some((p) => matchUrl(url, p))
  )
  return matching.find((config) => config.enabled) ?? matching[0]
}
