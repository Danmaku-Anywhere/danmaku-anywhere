import { inject, injectable } from 'inversify'
import type { IDanmakuProvider } from '@/background/services/providers/IDanmakuProvider'
import { type ILogger, LoggerSymbol } from '@/common/Logger'
import type { ProviderConfig } from '@/common/options/providerConfig/schema'
import { ManifestProviderService } from './ManifestProviderService'
import { ManifestRegistry } from './ManifestRegistry'

@injectable('Singleton')
export class DanmakuProviderFactory {
  constructor(
    @inject(ManifestRegistry) private readonly registry: ManifestRegistry,
    @inject(LoggerSymbol) private readonly logger: ILogger
  ) {}

  create(config: ProviderConfig): IDanmakuProvider {
    return new ManifestProviderService(
      {
        manifestId: config.manifestId,
        providerConfigId: config.id,
        configValues: config.configValues,
      },
      this.registry,
      this.logger
    )
  }
}
