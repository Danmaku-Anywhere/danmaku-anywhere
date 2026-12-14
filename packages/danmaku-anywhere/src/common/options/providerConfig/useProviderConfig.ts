import { useMutation } from '@tanstack/react-query'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { useInjectService } from '@/common/hooks/useInjectService'
import { providerConfigDescriptor } from '@/common/options/optionStores'
import { useConfigLookup } from '@/common/options/useConfigLookup'
import { useOptimisticListMutation } from '@/common/options/useOptimisticListMutation'
import { useOptionStoreQuery } from '@/common/options/useOptionStoreQuery'
import { bookmarkQueryKeys, storageQueryKeys } from '@/common/queries/queryKeys'
import { moveItem } from '@/common/utils/moveItem'
import { withLocalizedBuiltinNames } from './builtinNames'
import type { ProviderConfig, ProviderConfigOptions } from './schema'
import { ProviderConfigService } from './service'

export const useProviderConfig = () => {
  const {
    data: options,
    update,
    ...rest
  } = useOptionStoreQuery<ProviderConfigOptions>(providerConfigDescriptor)

  const { i18n } = useTranslation()
  const configs: ProviderConfig[] = useMemo(
    () => withLocalizedBuiltinNames(options.data, i18n.language),
    [options.data, i18n.language]
  )

  const methods = useConfigLookup(configs)

  return {
    ...rest,
    update,
    configs,
    ...methods,
  }
}

export const useEditProviderConfig = () => {
  const queryKey = storageQueryKeys.external('sync', ['providerConfig'])
  const meta = { invalidates: [queryKey] }

  const providerConfigService: ProviderConfigService = useInjectService(
    ProviderConfigService
  )

  const createMutation = useMutation({
    mutationFn: providerConfigService.create.bind(providerConfigService),
    meta,
  })

  const updateMutation = useMutation({
    mutationFn: ({
      id,
      config,
    }: {
      id: string
      config: Partial<ProviderConfig>
    }) => providerConfigService.update(id, config),
    meta,
  })

  const deleteMutation = useMutation({
    mutationFn: providerConfigService.delete.bind(providerConfigService),
    // Deleting a config also deletes its bookmarks in the background, so the
    // bookmark cache must refetch or the tree keeps showing dead stubs.
    meta: { invalidates: [queryKey, bookmarkQueryKeys.all()] },
  })

  const toggleMutation = useMutation({
    mutationFn: ({ id, enabled }: { id: string; enabled?: boolean }) =>
      providerConfigService.toggle(id, enabled),
    meta,
  })

  const reorderMutation = useOptimisticListMutation({
    queryKey,
    mutationFn: (input: { sourceIndex: number; destinationIndex: number }) =>
      providerConfigService.reorder(input.sourceIndex, input.destinationIndex),
    applyLocally: (items: ProviderConfig[], input) =>
      moveItem(items, input.sourceIndex, input.destinationIndex),
  })

  const reorderAllMutation = useOptimisticListMutation({
    queryKey,
    mutationFn: (orderedIds: string[]) =>
      providerConfigService.setOrder(orderedIds),
    applyLocally: (items: ProviderConfig[], orderedIds) => {
      const byId = new Map(items.map((config) => [config.id, config]))
      return orderedIds
        .map((id) => byId.get(id))
        .filter((config): config is ProviderConfig => config !== undefined)
    },
  })

  return {
    create: createMutation,
    update: updateMutation,
    remove: deleteMutation,
    toggle: toggleMutation,
    reorder: reorderMutation,
    reorderAll: reorderAllMutation,
  }
}
