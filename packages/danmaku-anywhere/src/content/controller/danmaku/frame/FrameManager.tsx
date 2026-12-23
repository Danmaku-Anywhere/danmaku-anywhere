import { useEventCallback } from '@mui/material'
import { useEffect } from 'react'
import { useToast } from '@/common/components/Toast/toastStore'
import { uiContainer } from '@/common/ioc/uiIoc'
import { Logger } from '@/common/Logger'
import { useExtensionOptions } from '@/common/options/extensionOptions/useExtensionOptions'
import { contentPlatform } from '@/common/platform/platform'
import { createRpcServer } from '@/common/rpc/server'
import { playerRpcClient } from '@/common/rpcClient/background/client'
import type {
  PlayerRelayEvents,
  VideoInfo,
} from '@/common/rpcClient/background/types'
import { reparentPopover } from '@/content/common/reparentPopover'
import { getDeepFullscreenElement } from '@/content/common/shadowDom/deepFullscreenElement'
import { CONTROLLER_ROOT_ID } from '@/content/controller/common/constants/rootId'
import { useActiveConfig } from '@/content/controller/common/context/useActiveConfig'
import {
  CONTROLLER_SESSION,
  syncFrame,
  unmountQuietly,
} from '@/content/controller/common/danmakuCommands'
import { FrameRegistry } from '@/content/controller/danmaku/frame/FrameRegistry'
import { selectBestFrame } from '@/content/controller/danmaku/frame/selectBestFrame'
import { useMigrateDanmaku } from '@/content/controller/danmaku/frame/useMigrateDanmaku'
import { usePreloadNextEpisode } from '@/content/controller/danmaku/frame/usePreloadNextEpisode'
import { getLatestPipelineEntry } from '@/content/controller/danmaku/panelState/latestPipelineEntry'
import { panelEntryForFrame } from '@/content/controller/danmaku/panelState/panelEntryForFrame'
import { useSegmentedVideo } from '@/content/controller/danmaku/segment/useSegmentedVideo'
import { useStore } from '@/content/controller/store/store'
import { occlusionStatusText } from '@/content/player/occlusion/occlusionStatusText'
import type { OcclusionStatus } from '@/content/player/occlusion/types'

const logger = Logger.sub('[FrameManager]')
const frameRegistry = uiContainer.get(FrameRegistry)

export const FrameManager = () => {
  const { toast } = useToast()

  const config = useActiveConfig()
  const { data: extensionOptions } = useExtensionOptions()

  const enableFullscreenInteraction =
    extensionOptions.playerOptions.enableFullscreenInteraction

  const { updateFrame } = useStore.use.frame()

  const { preloadNext, canLoadNext } = usePreloadNextEpisode()

  useMigrateDanmaku()

  const {
    handleVideoLoaded,
    handleVideoFinished,
    handleSegmentEdited,
    handleOverlapStep,
  } = useSegmentedVideo()

  const reEvaluateActiveFrame = useEventCallback(() => {
    const frame = useStore.getState().frame
    const bestFrameId = selectBestFrame(
      frame.allFrames,
      frame.activeFrame?.frameId
    )
    if (
      bestFrameId !== undefined &&
      bestFrameId !== frame.activeFrame?.frameId
    ) {
      frame.setActiveFrame(bestFrameId)
    }
  })

  const videoChangeHandler = useEventCallback(
    (frameId: number, data: VideoInfo) => {
      const frame = useStore.getState().frame.allFrames.get(frameId)
      updateFrame(frameId, {
        hasVideo: true,
        videoInfo: data,
        videoChangeCount: (frame?.videoChangeCount ?? 0) + 1,
        lastPlayTimestamp: data.playing
          ? Date.now()
          : (frame?.lastPlayTimestamp ?? 0),
      })
      reEvaluateActiveFrame()
    }
  )

  const videoStateChangeHandler = useEventCallback(
    (frameId: number, data: { playing: boolean; muted: boolean }) => {
      const frame = useStore.getState().frame.allFrames.get(frameId)
      if (!frame?.videoInfo) {
        return
      }
      updateFrame(frameId, {
        videoInfo: { ...frame.videoInfo, ...data },
        lastPlayTimestamp: data.playing ? Date.now() : frame.lastPlayTimestamp,
      })
      reEvaluateActiveFrame()
    }
  )

  const videoRemovedHandler = useEventCallback((frameId: number) => {
    const { danmaku } = useStore.getState()
    if (danmaku.mountedFrameId === frameId && !danmaku.outlivesVideo()) {
      void unmountQuietly()
    }
    updateFrame(frameId, {
      hasVideo: false,
      videoInfo: undefined,
    })
    reEvaluateActiveFrame()
  })

  const handleOcclusionStatus = useEventCallback((status: OcclusionStatus) => {
    const message = occlusionStatusText(status.reason)
    if (status.reason === 'downloading') {
      toast.info(message)
    } else {
      toast.error(message)
    }
  })

  const handlePreloadNext = useEventCallback(async (frameId: number) => {
    const activeFrame = useStore.getState().frame.activeFrame
    if (frameId !== activeFrame?.frameId || !canLoadNext()) {
      return
    }
    try {
      await preloadNext()
    } catch (error) {
      logger.debug('Failed to preload the next episode', error)
    }
  })

  const handleShowPopover = useEventCallback(() => {
    const root: HTMLDivElement | null = document.querySelector(
      `#${CONTROLLER_ROOT_ID}`
    )
    if (!root) {
      return
    }
    reparentPopover(
      root,
      document,
      enableFullscreenInteraction ? getDeepFullscreenElement(document) : null
    )
  })

  useEffect(() => {
    const controllerRpcServer = createRpcServer<PlayerRelayEvents>(
      {
        'relay:event:playerReady': async ({ frameId, data }) => {
          frameRegistry.registerFrame({
            frameId,
            url: data.url,
            documentId: data.documentId,
          })

          await playerRpcClient.player['relay:command:start']({
            data: { query: config.mediaQuery, session: CONTROLLER_SESSION },
            frameId,
          })
          updateFrame(frameId, { started: true })
          await syncFrame(frameId)
        },
        'relay:event:playerUnload': async ({ frameId }) => {
          frameRegistry.unregisterFrame(frameId)
          reEvaluateActiveFrame()
        },
        'relay:event:videoChange': async ({ frameId, data }) => {
          videoChangeHandler(frameId, data)
        },
        'relay:event:videoRemoved': async ({ frameId }) => {
          videoRemovedHandler(frameId)
        },
        'relay:event:videoStateChange': async ({ frameId, data }) => {
          videoStateChangeHandler(frameId, data)
        },
        'relay:event:segmentVideoLoaded': async ({ frameId, data }) => {
          handleVideoLoaded(frameId, data)
        },
        'relay:event:segmentVideoFinished': async ({ frameId, data }) => {
          handleVideoFinished(frameId, data)
        },
        'relay:event:segmentEdited': async ({ data }) => {
          handleSegmentEdited(data)
        },
        'relay:event:segmentOverlapStep': async ({ data }) => {
          handleOverlapStep(data)
        },
        'relay:event:preloadNextEpisode': async ({ frameId }) => {
          handlePreloadNext(frameId)
        },
        'relay:event:showPopover': async () => handleShowPopover(),
        'relay:event:userInteraction': async () => {
          window.dispatchEvent(new Event('touchmove'))
        },
        'relay:event:occlusionStatus': async ({ data }) => {
          handleOcclusionStatus(data)
        },
        'relay:event:requestPanelState': async ({ frameId }) => {
          const entry = panelEntryForFrame(
            getLatestPipelineEntry(),
            frameId,
            useStore.getState().frame.activeFrame?.frameId
          )
          void playerRpcClient.player['relay:command:syncPanelState'](
            { frameId, data: entry },
            { optional: true, silent: true }
          )
        },
      },
      { logger }
    )

    controllerRpcServer.listen(contentPlatform.runtime.onMessage)

    return () => {
      controllerRpcServer.unlisten(contentPlatform.runtime.onMessage)
    }
  }, [])

  useEffect(() => {
    // Players that loaded before the controller re-send playerReady on this.
    void playerRpcClient.player['relay:command:controllerReady'](
      { frameId: 0, data: { session: CONTROLLER_SESSION } },
      { optional: true }
    )
  }, [])

  return null
}
