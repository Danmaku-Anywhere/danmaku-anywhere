import { uiContainer } from '@/common/ioc/uiIoc'
import { i18n } from '@/common/localization/i18n'
import { withLocalizedBuiltinNames } from '@/common/options/providerConfig/builtinNames'
import type { ProviderConfig } from '@/common/options/providerConfig/schema'
import { ProviderConfigService } from '@/common/options/providerConfig/service'

export async function sourceConfigs(): Promise<ProviderConfig[]> {
  const configs = await uiContainer.get(ProviderConfigService).getAll()
  return withLocalizedBuiltinNames(configs, i18n.language)
}
