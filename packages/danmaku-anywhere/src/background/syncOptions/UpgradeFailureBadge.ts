import { inject, injectable } from 'inversify'
import {
  failedOnThisBuild,
  STALE_RUN_MS,
  staleAt,
  UPGRADE_RUN_KEY,
  type UpgradeRun,
} from '@/common/options/upgrade/upgradeRun'
import { type ActionApi, ActionApiSymbol } from '@/common/platform/ActionApi'
import {
  type StorageAreasApi,
  StorageAreasApiSymbol,
} from '@/common/platform/StorageAreasApi'
import { type TabsApi, TabsApiSymbol } from '@/common/platform/TabsApi'
import { ExtStorageService } from '@/common/storage/ExtStorageService'
import { selectStorageArea } from '@/common/storage/getStorageArea'

const BADGE_TEXT = '!'

// Marks the toolbar icon while the options upgrade is failed, since content
// scripts cannot show anything until it succeeds and the popup is where the
// user can retry.
@injectable('Singleton')
export class UpgradeFailureBadge {
  private readonly run: ExtStorageService<UpgradeRun>
  private showing = false
  private staleTimer?: ReturnType<typeof setTimeout>

  constructor(
    @inject(TabsApiSymbol) private tabs: TabsApi,
    @inject(ActionApiSymbol) private readonly action: ActionApi,
    @inject(StorageAreasApiSymbol) storage: StorageAreasApi
  ) {
    this.run = new ExtStorageService<UpgradeRun>(
      UPGRADE_RUN_KEY,
      selectStorageArea(storage, 'local')
    )
  }

  setup() {
    let changes = 0
    this.run.subscribe((run) => {
      changes += 1
      void this.show(run)
    })
    this.run.setup()
    // A change that lands while the first read is in flight is newer than
    // what the read returns.
    void this.run.read().then((run) => {
      if (changes === 0) {
        return this.show(run)
      }
    })
  }

  // Badge text set for a tab hides the global one, so whoever writes per-tab
  // badge text has to leave it alone while this is showing.
  isShowing(): boolean {
    return this.showing
  }

  private async show(run: UpgradeRun | undefined) {
    // A run cut off mid-way leaves no change event behind.
    clearTimeout(this.staleTimer)
    const deadline = staleAt(run)
    if (deadline !== undefined && deadline > Date.now()) {
      this.staleTimer = setTimeout(
        () => {
          void this.show(run)
        },
        Math.min(deadline - Date.now(), STALE_RUN_MS)
      )
    }
    const failed = failedOnThisBuild(run, Date.now()) !== undefined
    const wasShowing = this.showing
    this.showing = failed
    if (failed) {
      await this.action.setBadgeBackgroundColor({ color: '#d32f2f' })
      await this.setText(BADGE_TEXT)
    } else if (wasShowing) {
      await this.setText('')
    } else {
      await this.action.setBadgeText({ text: '' })
    }
  }

  private async setText(text: string) {
    await this.action.setBadgeText({ text })
    const tabs = await this.tabs.query({})
    await Promise.all(
      tabs.map((tab) => {
        if (tab.id === undefined) {
          return undefined
        }
        return this.action.setBadgeText({ text, tabId: tab.id })
      })
    )
  }
}
