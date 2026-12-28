import { useAnyLoading } from '@/common/hooks/useAnyLoading'
import { isConfigIncomplete } from '@/common/options/mountConfig/isPermissive'
import { useActiveConfig } from '@/content/controller/common/context/useActiveConfig'
import { useStore } from '@/content/controller/store/store'

export type FabColor = 'primary' | 'success' | 'error'

function getColor(isDisconnected: boolean, isMounted: boolean): FabColor {
  if (isDisconnected) {
    return 'error'
  }
  return isMounted ? 'success' : 'primary'
}

export function useFabStatus() {
  const isAnyLoading = useAnyLoading()
  const { isMounted } = useStore.use.danmaku()
  const isDisconnected = useStore.use.isDisconnected()
  const isPicking = useStore((state) => state.integrationForm.isPicking)
  const activeConfig = useActiveConfig()

  return {
    color: getColor(isDisconnected, isMounted),
    isLoading: !isDisconnected && isAnyLoading,
    isIncomplete: isConfigIncomplete(activeConfig),
    isPicking,
  }
}
