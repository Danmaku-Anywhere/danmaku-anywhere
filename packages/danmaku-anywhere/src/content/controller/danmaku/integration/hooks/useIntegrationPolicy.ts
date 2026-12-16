import { useEventCallback } from '@mui/material'
import { useEffect, useState } from 'react'
import { uiContainer } from '@/common/ioc/uiIoc'
import { useActiveConfig } from '@/content/controller/common/context/useActiveConfig'
import { useActiveIntegration } from '@/content/controller/common/context/useActiveIntegration'
import { useLoadDanmaku } from '@/content/controller/common/hooks/useLoadDanmaku'
import { IntegrationController } from '@/content/controller/danmaku/integration/IntegrationController'
import { useStore } from '@/content/controller/store/store'
import { useSyncIntegrationManualMode } from './useSyncIntegrationManualMode'
import { useWarnIncompleteConfig } from './useWarnIncompleteConfig'

/**
 * Connects the controller's settings and active video to an
 * IntegrationController, which does the work.
 */
export const useIntegrationPolicy = () => {
  const [controller, setController] = useState<IntegrationController>()

  const activeFrameVideoKey = useStore((s) => {
    const af = s.frame.activeFrame
    if (!af?.hasVideo) {
      return undefined
    }
    return `${af.frameId}:${af.videoChangeCount}`
  })
  const integrationPolicy = useActiveIntegration()
  const activeConfig = useActiveConfig()
  const isManual = useSyncIntegrationManualMode()
  const isConfigIncomplete = useWarnIncompleteConfig()

  const { refreshComments } = useLoadDanmaku()
  const refresh = useEventCallback((signal: AbortSignal) => {
    void refreshComments({ signal })
  })

  useEffect(() => {
    const created = uiContainer.get(IntegrationController)
    created.start(refresh)
    setController(created)
    return () => {
      created.dispose()
    }
  }, [refresh])

  // Declared before configure, so a new observer starts on the current video.
  useEffect(() => {
    controller?.setVideo(activeFrameVideoKey)
  }, [controller, activeFrameVideoKey])

  useEffect(() => {
    if (!controller) {
      return
    }
    if (isManual || isConfigIncomplete) {
      controller.configure(null)
      return
    }
    controller.configure({
      config: activeConfig,
      policy: integrationPolicy?.policy ?? null,
    })
  }, [
    controller,
    activeConfig,
    integrationPolicy,
    isManual,
    isConfigIncomplete,
  ])
}
