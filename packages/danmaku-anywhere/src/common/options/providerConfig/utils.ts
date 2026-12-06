import type { ProviderConfig } from './schema'

// Without a config id the request went to the source automatic matching uses,
// which is the first enabled one that supports it.
export function findSourceName(
  configs: ProviderConfig[],
  providerConfigId?: string
): string | undefined {
  if (providerConfigId !== undefined) {
    return configs.find((config) => config.id === providerConfigId)?.name
  }
  return configs.find((config) => config.enabled)?.name
}
