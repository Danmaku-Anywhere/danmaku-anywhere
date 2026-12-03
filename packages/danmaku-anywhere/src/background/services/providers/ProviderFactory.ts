import { inject, injectable } from 'inversify'
import type { IDanmakuProvider } from '@/background/services/providers/IDanmakuProvider'
import { type ILogger, LoggerSymbol } from '@/common/Logger'
import { isBuiltinConfig } from '@/common/options/providerConfig/displayName'
import type { ProviderConfig } from '@/common/options/providerConfig/schema'
import { isLegacyMacCms } from '@/common/options/providerConfig/utils'
import { MacCmsProviderService } from './MacCmsProviderService'
import { ManifestProviderService } from './ManifestProviderService'
import { ManifestRegistry } from './ManifestRegistry'

@injectable('Singleton')
export class DanmakuProviderFactory {
  constructor(
    @inject(ManifestRegistry) private readonly registry: ManifestRegistry,
    @inject(LoggerSymbol) private readonly logger: ILogger
  ) {}

  create(config: ProviderConfig): IDanmakuProvider {
    // MacCMS has no manifest; it resolves through the legacy service.
    if (isLegacyMacCms(config)) {
      return new MacCmsProviderService(config, this.logger)
    }
    return new ManifestProviderService(
      {
        manifestId: config.manifestId,
        providerConfigId: config.id,
        configValues: config.configValues,
        allowLocalOrigins: !isBuiltinConfig(config) && config.allowLocalOrigins,
      },
      this.registry,
      this.logger
    )
  }
}
