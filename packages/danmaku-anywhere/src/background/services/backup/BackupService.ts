import {
  createCloudBackup as createCloudBackupApi,
  downloadCloudBackup as downloadCloudBackupApi,
  listCloudBackups,
} from '@danmaku-anywhere/backend-sdk/backup'
import { inject, injectable } from 'inversify'
import { ConfigStateService } from '@/background/services/backup/ConfigStateService'
import type { IBackupSink } from '@/background/services/backup/sinks/IBackupSink'
import { ProviderService } from '@/background/services/providers/ProviderService'
import { ApiAddressService } from '@/common/apiAddress/ApiAddressService'
import { BackupFileError } from '@/common/backup/BackupFileError'
import type {
  BackupData,
  BackupRestoreResult,
  CloudBackupItem,
} from '@/common/backup/dto'
import { UserAuthStore } from '@/common/options/userAuth/service'

@injectable('Singleton')
export class BackupService {
  constructor(
    @inject(ConfigStateService)
    private configStateService: ConfigStateService,
    @inject(UserAuthStore)
    private userAuthStore: UserAuthStore,
    @inject(ProviderService)
    private providerService: ProviderService,
    @inject(ApiAddressService) private apiAddress: ApiAddressService
  ) {}

  async getBackupData(): Promise<BackupData> {
    return this.configStateService.getState()
  }

  async importAll(backup: unknown): Promise<BackupRestoreResult> {
    let backupData = backup
    if (typeof backup === 'string') {
      try {
        backupData = JSON.parse(backup)
      } catch {
        throw new BackupFileError(
          'notJson',
          'Failed to parse backup data as JSON'
        )
      }
    }
    const result = await this.configStateService.restoreState(backupData)
    // providerConfig version 1 is the pre-manifest shape, whose built-in names
    // were fixed English literals.
    if (
      (backupData as BackupData).services.providerConfig?.version === 1 &&
      result.details.providerConfig?.success
    ) {
      await this.providerService.localizeLegacyBuiltinNames()
    }
    return result
  }

  async backupTo(sink: IBackupSink): Promise<void> {
    const data = await this.configStateService.getState()
    await sink.save(data)
  }

  private async getAuth() {
    await this.userAuthStore.ensureReady()
    return { token: this.userAuthStore.getTokenSync() }
  }

  async getCloudBackups(): Promise<CloudBackupItem[]> {
    const auth = await this.getAuth()
    return this.apiAddress.runSdkCall(async () => {
      const result = await listCloudBackups(auth)
      if (!result.success) {
        throw result.error
      }
      return result.data
    })
  }

  async createCloudBackup(): Promise<{ success: boolean; id: string }> {
    const data = await this.getBackupData()
    const auth = await this.getAuth()
    return this.apiAddress.runSdkCall(async () => {
      const result = await createCloudBackupApi(
        data,
        data.meta.extensionVersion,
        auth
      )
      if (!result.success) {
        throw result.error
      }
      return result.data
    })
  }

  async downloadCloudBackup(id: string): Promise<unknown> {
    const auth = await this.getAuth()
    return this.apiAddress.runSdkCall(async () => {
      const result = await downloadCloudBackupApi(id, auth)
      if (!result.success) {
        throw result.error
      }
      return result.data
    })
  }
}
