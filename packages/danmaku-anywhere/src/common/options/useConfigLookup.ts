import { useMemo } from 'react'

interface LookupConfig {
  id: string
}

export function useConfigLookup<T extends LookupConfig>(configs: T[]) {
  return useMemo(
    () => ({
      getProviderById: (id: string) =>
        configs.find((config) => config.id === id),
    }),
    [configs]
  )
}
