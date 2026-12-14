import { useMemo } from 'react'

interface LookupConfig {
  id: string
  enabled: boolean
}

export function useConfigLookup<T extends LookupConfig>(configs: T[]) {
  return useMemo(
    () => ({
      enabledProviders: configs.filter((config) => config.enabled),
      getProviderById: (id: string) =>
        configs.find((config) => config.id === id),
    }),
    [configs]
  )
}
