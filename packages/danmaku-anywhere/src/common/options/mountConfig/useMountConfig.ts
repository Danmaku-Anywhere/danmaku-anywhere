import { useMutation } from '@tanstack/react-query'
import { useMemo } from 'react'
import { useInjectService } from '@/common/hooks/useInjectService'
import type {
  AutomationMode,
  MountConfig,
  MountConfigOptions,
} from '@/common/options/mountConfig/schema'
import { MountConfigService } from '@/common/options/mountConfig/service'
import { mountConfigDescriptor } from '@/common/options/optionStores'
import { useOptimisticListMutation } from '@/common/options/useOptimisticListMutation'
import { useOptionStoreQuery } from '@/common/options/useOptionStoreQuery'
import { storageQueryKeys } from '@/common/queries/queryKeys'
import { matchUrl } from '@/common/utils/matchUrl'
import { moveItem } from '@/common/utils/moveItem'

export const useMountConfig = () => {
  const {
    data: options,
    update,
    ...rest
  } = useOptionStoreQuery<MountConfigOptions>(mountConfigDescriptor)

  const methods = useMemo(() => {
    const matchByUrl = (url: string) => {
      const { data: configs } = options

      return configs
        .filter((config) => config.enabled)
        .find((config) => {
          const { patterns } = config
          return patterns.some((pattern) => matchUrl(url, pattern))
        })
    }

    return {
      matchByUrl,
    }
  }, [options])

  const configs: MountConfig[] = options.data

  return {
    ...rest,
    update,
    configs,
    ...methods,
  }
}

export const useEditMountConfig = () => {
  const queryKey = storageQueryKeys.external('sync', ['mountConfig'])
  const meta = { invalidates: [queryKey] }

  const mountConfigService: MountConfigService =
    useInjectService(MountConfigService)

  const createMutation = useMutation({
    mutationFn: mountConfigService.create.bind(mountConfigService),
    meta,
  })

  const updateMutation = useMutation({
    mutationFn: ({
      id,
      config,
    }: {
      id: string
      config: Partial<MountConfig>
    }) => mountConfigService.update(id, config),
    meta,
  })

  const deleteMutation = useMutation({
    mutationFn: mountConfigService.delete.bind(mountConfigService),
    meta,
  })

  const setIntegrationMutation = useMutation({
    mutationFn: (input: { configId: string; integrationId?: string }) => {
      return mountConfigService.setIntegration(
        input.configId,
        input.integrationId
      )
    },
    meta,
  })

  const reorderMutation = useOptimisticListMutation({
    queryKey,
    mutationFn: (input: { sourceIndex: number; destinationIndex: number }) =>
      mountConfigService.reorder(input.sourceIndex, input.destinationIndex),
    applyLocally: (items: MountConfig[], input) =>
      moveItem(items, input.sourceIndex, input.destinationIndex),
  })

  const changeModeMutation = useMutation({
    mutationFn: ({ id, mode }: { id: string; mode: AutomationMode }) =>
      mountConfigService.changeMode(id, mode),
    meta,
  })

  return {
    create: createMutation,
    update: updateMutation,
    remove: deleteMutation,
    setIntegration: setIntegrationMutation,
    reorder: reorderMutation,
    setMode: changeModeMutation,
  }
}
