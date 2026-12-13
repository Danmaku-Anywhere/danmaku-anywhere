import { inject, injectable } from 'inversify'
import { type ILogger, LoggerSymbol } from '@/common/Logger'
import { DanmakuOptionsService } from '@/common/options/danmakuOptions/service'
import { ExtensionOptionsService } from '@/common/options/extensionOptions/service'
import { OptionsUpgradeService } from '@/common/options/upgrade/OptionsUpgradeService'
import {
  type ExtensionRuntimeApi,
  ExtensionRuntimeApiSymbol,
} from '@/common/platform/ExtensionRuntimeApi'
import {
  type StorageAreasApi,
  StorageAreasApiSymbol,
} from '@/common/platform/StorageAreasApi'
import { ExtStorageService } from '@/common/storage/ExtStorageService'
import { selectStorageArea } from '@/common/storage/getStorageArea'
import { tryCatch } from '@/common/utils/tryCatch'

@injectable()
export class OptionsManager {
  private logger: ILogger
  private readonly releaseNotesPending: ExtStorageService<boolean>

  constructor(
    @inject(ExtensionOptionsService)
    private extensionOptionsService: ExtensionOptionsService,
    @inject(DanmakuOptionsService)
    private danmakuOptionsService: DanmakuOptionsService,
    @inject(OptionsUpgradeService)
    private upgradeService: OptionsUpgradeService,
    @inject(LoggerSymbol)
    logger: ILogger,
    @inject(ExtensionRuntimeApiSymbol)
    private readonly runtime: ExtensionRuntimeApi,
    @inject(StorageAreasApiSymbol) storage: StorageAreasApi
  ) {
    this.logger = logger.sub('[OptionsManager]')
    this.releaseNotesPending = new ExtStorageService<boolean>(
      'releaseNotesPending',
      selectStorageArea(storage, 'local')
    )
  }

  setup() {
    this.runtime.onInstalled.addListener((details) => {
      return this.onInstalled(details).catch((err) => {
        this.logger.error('Install handling failed', err)
      })
    })

    this.runtime.onStartup.addListener(() => {
      this.ensureUpgraded()
    })

    // The worker can be killed mid-upgrade, and the next wake may be a popup or
    // a message rather than an install or startup event.
    this.ensureUpgraded()
    void this.showPendingReleaseNotes()
  }

  private async onInstalled(details: chrome.runtime.InstalledDetails) {
    this.upgradeService.upgrade().catch(() => undefined)

    if (details.reason === 'update') {
      if (!import.meta.env.DEV) {
        await this.releaseNotesPending.set(true)
        void this.showPendingReleaseNotes()
      }
      this.logger.info('Danmaku Anywhere Updated')
    } else {
      this.logger.info('Danmaku Anywhere Installed')
    }

    if (details.reason === 'install') {
      // if mobile, update styles to be more mobile friendly
      void tryCatch(async () => {
        const platformInfo = await this.runtime.getPlatformInfo()
        if (platformInfo.os === 'android') {
          this.logger.info('Updating danmaku style for android')
          const existing = await this.danmakuOptionsService.get()
          return this.danmakuOptionsService.update({
            style: {
              ...existing.style,
              fontSize: 18,
            },
            trackHeight: 20,
          })
        }
      })
    }
  }

  // The flag lives in extensionOptions, which cannot be written until the
  // upgrade succeeds. The request is kept outside it so a worker stopped
  // before then still shows the release notes after a later wake.
  private async showPendingReleaseNotes() {
    const [, error] = await tryCatch(async () => {
      if (!(await this.releaseNotesPending.read())) {
        return
      }
      await this.extensionOptionsService.update({ showReleaseNotes: true })
      await this.releaseNotesPending.delete()
    })
    if (error) {
      this.logger.error('Failed to request the release notes', error)
    }
  }

  // The upgrade service logs the failure and readiness reports it.
  private ensureUpgraded() {
    this.upgradeService.ensureUpgraded().catch(() => undefined)
  }
}
