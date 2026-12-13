import { ContextMenuId } from '@/background/contextMenu/contextMenuId'
import type { MountConfig } from '@/common/options/mountConfig/schema'
import type { MountConfigService } from '@/common/options/mountConfig/service'
import type { ContextMenusApi } from '@/common/platform/ContextMenusApi'
import type { TabsApi } from '@/common/platform/TabsApi'
import { matchUrl } from '@/common/utils/matchUrl'
import { createTaskQueue } from '@/common/utils/taskQueue'

import { platform } from '@/common/platform/platform'
import { tryCatch } from '@/common/utils/tryCatch'

const q = createTaskQueue()

async function rebuildForActiveTab(
  mountConfigService: MountConfigService,
  tabs: TabsApi,
  contextMenus: ContextMenusApi
) {
  await tryCatch(async () => contextMenus.remove(ContextMenuId.TOGGLE_SITE))

  const [tab] = await tabs.query({
    active: true,
    lastFocusedWindow: true,
  })
  const configs = await mountConfigService.getAll()
  const matched = tab?.url ? findMatchingConfig(configs, tab.url) : undefined

  contextMenus.create({
    id: ContextMenuId.TOGGLE_SITE,
    type: 'checkbox',
    title: platform.i18n.getMessage('menuEnableOnSite'),
    checked: matched?.enabled ?? false,
    contexts: ['page'],
    documentUrlPatterns: ['http://*/*', 'https://*/*'],
  })
}

export function rebuildDynamicMenus(
  mountConfigService: MountConfigService,
  tabs: TabsApi,
  contextMenus: ContextMenusApi
) {
  return q.run(() =>
    rebuildForActiveTab(mountConfigService, tabs, contextMenus)
  )
}

export function findMatchingConfig(configs: MountConfig[], url: string) {
  const matching = configs.filter((config) =>
    config.patterns.some((p) => matchUrl(url, p))
  )
  return matching.find((config) => config.enabled) ?? matching[0]
}
