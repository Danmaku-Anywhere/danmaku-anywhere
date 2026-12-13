import { inject, injectable } from 'inversify'
import { type ILogger, LoggerSymbol } from '@/common/Logger'
import type { MountConfig } from '@/common/options/mountConfig/schema'
import { MountConfigService } from '@/common/options/mountConfig/service'
import { type TabsApi, TabsApiSymbol } from '@/common/platform/TabsApi'

/**
 * Registering or unregistering content scripts only affects future
 * navigations, so open tabs keep whatever they loaded with. This diffs the
 * enabled patterns on every mount config change and reloads tabs that newly
 * match one, or that stopped matching all of them.
 */
@injectable('Singleton')
export class MountConfigTabReloader {
  private logger: ILogger
  private previousEnabledPatterns = new Set<string>()
  private initialized = false

  constructor(
    @inject(MountConfigService)
    private mountConfigService: MountConfigService,
    @inject(TabsApiSymbol) private tabs: TabsApi,
    @inject(LoggerSymbol) logger: ILogger
  ) {
    this.logger = logger.sub('[MountConfigTabReloader]')
  }

  setup() {
    // Register the change listener first so we don't miss events that arrive
    // while the initial getAll() is still in flight. Whichever of the two
    // completes first seeds `previousEnabledPatterns`; the other is a no-op
    // guarded by `initialized`.
    this.mountConfigService.options.onChange(async (configs) => {
      if (!configs) {
        return
      }
      await this.handleConfigChange(configs)
    })

    void this.initializePreviousPatterns()
  }

  private async initializePreviousPatterns() {
    const configs = await this.mountConfigService.getAll()
    if (this.initialized) {
      // An onChange already seeded us with fresher data — don't overwrite.
      return
    }
    this.previousEnabledPatterns = collectEnabledPatterns(configs)
    this.initialized = true
  }

  private async handleConfigChange(configs: MountConfig[]) {
    // Skip the first change event before our baseline is ready, otherwise we
    // would treat every existing pattern as newly-added on startup.
    if (!this.initialized) {
      this.previousEnabledPatterns = collectEnabledPatterns(configs)
      this.initialized = true
      return
    }

    const nextPatterns = collectEnabledPatterns(configs)
    const addedPatterns = difference(nextPatterns, this.previousEnabledPatterns)
    const removedPatterns = difference(
      this.previousEnabledPatterns,
      nextPatterns
    )
    this.previousEnabledPatterns = nextPatterns

    const tabsToReload = new Map<number, chrome.tabs.Tab>()
    for (const tab of await this.queryTabs(addedPatterns)) {
      addTab(tabsToReload, tab)
    }

    const stillMatching = new Set<number | undefined>()
    if (removedPatterns.length > 0) {
      for (const tab of await this.queryTabs([...nextPatterns])) {
        stillMatching.add(tab.id)
      }
    }
    for (const tab of await this.queryTabs(removedPatterns)) {
      if (!stillMatching.has(tab.id)) {
        addTab(tabsToReload, tab)
      }
    }

    await this.reloadTabs([...tabsToReload.values()])
  }

  // One query per pattern, since tabs.query rejects the whole call if
  // any pattern in the list is invalid.
  private async queryTabs(patterns: string[]): Promise<chrome.tabs.Tab[]> {
    const tabs: chrome.tabs.Tab[] = []
    for (const pattern of patterns) {
      try {
        tabs.push(...(await this.tabs.query({ url: pattern })))
      } catch (error) {
        this.logger.debug('Failed to query tabs for pattern', {
          pattern,
          error,
        })
      }
    }
    return tabs
  }

  private async reloadTabs(tabs: chrome.tabs.Tab[]) {
    for (const tab of tabs) {
      if (tab.id === undefined) {
        continue
      }
      this.logger.debug('Reloading tab', { tabId: tab.id, url: tab.url })
      try {
        await this.tabs.reload(tab.id)
      } catch (error) {
        this.logger.debug('Failed to reload tab', { tabId: tab.id, error })
      }
    }
  }
}

function collectEnabledPatterns(configs: MountConfig[]): Set<string> {
  const patterns = new Set<string>()
  for (const config of configs) {
    if (!config.enabled) {
      continue
    }
    for (const pattern of config.patterns) {
      patterns.add(pattern)
    }
  }
  return patterns
}

function difference(a: Set<string>, b: Set<string>): string[] {
  return [...a].filter((pattern) => !b.has(pattern))
}

function addTab(tabs: Map<number, chrome.tabs.Tab>, tab: chrome.tabs.Tab) {
  if (tab.id !== undefined) {
    tabs.set(tab.id, tab)
  }
}
