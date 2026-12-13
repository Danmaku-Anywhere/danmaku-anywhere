import { inject, injectable } from 'inversify'
import { type ILogger, LoggerSymbol } from '@/common/Logger'
import { MountConfigService } from '@/common/options/mountConfig/service'
import {
  type ScriptingApi,
  ScriptingApiSymbol,
} from '@/common/platform/ScriptingApi'
import { type TabsApi, TabsApiSymbol } from '@/common/platform/TabsApi'
import { matchUrl } from '@/common/utils/matchUrl'
import { tryCatch } from '@/common/utils/tryCatch'
import { SHADOW_HOOK_MARKER } from '@/content/common/shadowDom/shadowHookMarker'
import controllerScript from '@/content/controller?script'
import shadowHookScript from '@/content/shadowHook/index.iife?script'

// Runs in the page's main world, so it cannot use anything from this module.
// The shadow hook is registered to run at document_start, so a page that has
// finished loading without its marker did not get the registered scripts.
export function hasShadowHookMarker(marker: string): boolean {
  return Symbol.for(marker) in window
}

/**
 * Right after the browser starts, Chrome can load the first pages before it
 * has loaded the extension's registered content scripts, so those pages get
 * neither the controller nor the shadow hook. This injects both into a page on
 * an enabled site when the registered ones did not run.
 */
@injectable('Singleton')
export class MissedInjectionRecoveryService {
  private logger: ILogger
  private readonly inFlight = new Set<number>()

  constructor(
    @inject(MountConfigService)
    private mountConfigService: MountConfigService,
    @inject(TabsApiSymbol) private tabs: TabsApi,
    @inject(ScriptingApiSymbol) private scripting: ScriptingApi,
    @inject(LoggerSymbol) logger: ILogger
  ) {
    this.logger = logger.sub('[MissedInjectionRecoveryService]')
  }

  setup() {
    this.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
      if (changeInfo.status !== 'complete' || !tab.url) {
        return
      }
      void this.recover(tabId, tab.url)
    })
    void this.recoverOpenTabs()
  }

  // A page can finish loading while the worker is still starting, and its
  // completed update is then never delivered. Pages still loading are swept
  // too: executeScript waits for them to go idle.
  async recoverOpenTabs() {
    const tabs = await this.tabs.query({})
    await Promise.all(
      tabs.map((tab) => {
        if (tab.id === undefined || !tab.url) {
          return
        }
        return this.recover(tab.id, tab.url)
      })
    )
  }

  async recover(tabId: number, url: string) {
    if (this.inFlight.has(tabId)) {
      return
    }
    this.inFlight.add(tabId)
    const [, error] = await tryCatch(() => this.injectIfMissed(tabId, url))
    this.inFlight.delete(tabId)
    if (error) {
      this.logger.debug('Could not check the tab for missed scripts', error)
    }
  }

  private async injectIfMissed(tabId: number, url: string) {
    if (!(await this.isEnabledSite(url))) {
      return
    }
    const target = { tabId, frameIds: [0] }
    const [probe] = await this.scripting.executeScript({
      target,
      world: 'MAIN',
      func: hasShadowHookMarker,
      args: [SHADOW_HOOK_MARKER],
    })
    if (probe?.result !== false) {
      return
    }
    this.logger.info('Registered scripts did not run, injecting them', url)
    await this.scripting.executeScript({
      target,
      world: 'MAIN',
      files: [shadowHookScript],
    })
    await this.scripting.executeScript({
      target,
      world: 'ISOLATED',
      files: [controllerScript],
    })
  }

  private async isEnabledSite(url: string): Promise<boolean> {
    const configs = await this.mountConfigService.getAll()
    return configs.some((config) => {
      return (
        config.enabled &&
        config.patterns.some((pattern) => matchUrl(url, pattern))
      )
    })
  }
}
