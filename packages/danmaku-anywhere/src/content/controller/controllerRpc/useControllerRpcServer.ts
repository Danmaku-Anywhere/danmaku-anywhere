import { useEventCallback } from '@mui/material'
import { useEffect } from 'react'
import { useInvalidateSeasonAndEpisode } from '@/common/hooks/useInvalidateSeasonAndEpisode'
import { contentPlatform } from '@/common/platform/platform'
import { createRpcServer } from '@/common/rpc/server'
import type { ControllerMethods } from '@/common/rpcClient/controller/types'
import { useStore } from '@/content/controller/store/store'
import { useManualDanmaku } from './useManualDanmaku'

export const useControllerRpcServer = () => {
  const { handleUnsetDanmaku, handleSetDanmaku } = useManualDanmaku()

  const invalidateSeasonAndEpisode = useInvalidateSeasonAndEpisode()

  const handleGetDanmakuState = useEventCallback(() => {
    return {
      manual: useStore.getState().danmaku.isManual,
      isMounted: useStore.getState().danmaku.isMounted,
    }
  })

  useEffect(() => {
    const tabRpcServer = createRpcServer<ControllerMethods>({
      ping: async () => true,
      danmakuMount: async (episodes) => {
        const result = await handleSetDanmaku(episodes)
        if (result.status === 'failed') {
          throw result.error
        }
        if (result.status === 'cancelled') {
          throw new Error('Another mount replaced this one')
        }
      },
      danmakuUnmount: async () => {
        const success = await handleUnsetDanmaku()
        if (!success) {
          throw new Error('Failed to unmount danmaku')
        }
      },
      danmakuGetState: async () => {
        return handleGetDanmakuState() ?? null
      },
      invalidateCache: async () => {
        invalidateSeasonAndEpisode()
      },
    })

    tabRpcServer.listen(contentPlatform.runtime.onMessage)

    return () => {
      tabRpcServer.unlisten(contentPlatform.runtime.onMessage)
    }
  }, [handleSetDanmaku, handleUnsetDanmaku, handleGetDanmakuState])

  return null
}
