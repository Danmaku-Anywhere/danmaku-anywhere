import { useEffect } from 'react'
import { Logger } from '@/common/Logger'
import { useActiveConfig } from '@/content/controller/common/context/useActiveConfig'
import { useStore } from '@/content/controller/store/store'

export const useSyncIntegrationManualMode = () => {
  const { mode } = useActiveConfig()
  const { toggleManualMode, isManual } = useStore.use.danmaku()

  // Keyed on the mode alone, so editing the site's rules does not resume a
  // tab the user paused.
  useEffect(() => {
    toggleManualMode(mode === 'manual')
    Logger.debug(`Using mode: ${mode}`)
  }, [mode, toggleManualMode])

  return isManual
}
