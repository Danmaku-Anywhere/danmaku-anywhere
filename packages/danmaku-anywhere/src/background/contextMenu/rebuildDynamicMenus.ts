import { ContextMenuId } from '@/background/contextMenu/contextMenuId'
import type { MountConfig } from '@/common/options/mountConfig/schema'
import type { MountConfigService } from '@/common/options/mountConfig/service'
import type { ContextMenusApi } from '@/common/platform/ContextMenusApi'
import type { I18nApi } from '@/common/platform/I18nApi'
import type { TabsApi } from '@/common/platform/TabsApi'
import { matchUrl } from '@/common/utils/matchUrl'
import { createTaskQueue } from '@/common/utils/taskQueue'
import { tryCatch } from '@/common/utils/tryCatch'

export interface DynamicMenuDeps {
  mountConfigService: Pick<MountConfigService, 'getAll'>
  tabs: Pick<TabsApi, 'query'>
  contextMenus: Pick<ContextMenusApi, 'create' | 'remove'>
  i18n: I18nApi
}

const q = createTaskQueue()

async function rebuildForActiveTab({
  mountConfigService,
  tabs,
  contextMenus,
  i18n,
}: DynamicMenuDeps) {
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
    title: i18n.getMessage('menuEnableOnSite'),
    checked: matched?.enabled ?? false,
    contexts: ['page'],
    documentUrlPatterns: ['http://*/*', 'https://*/*'],
  })
}

export function rebuildDynamicMenus(deps: DynamicMenuDeps) {
  return q.run(() => rebuildForActiveTab(deps))
}

export function findMatchingConfig(configs: MountConfig[], url: string) {
  const matching = configs.filter((config) =>
    config.patterns.some((p) => matchUrl(url, p))
  )
  return matching.find((config) => config.enabled) ?? matching[0]
}
