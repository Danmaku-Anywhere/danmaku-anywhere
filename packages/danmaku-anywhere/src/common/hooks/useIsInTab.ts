import { useSuspenseQuery } from '@tanstack/react-query'
import { hasExtensionRuntime, platform } from '@/common/platform/platform'

async function detectIsInTab(): Promise<boolean> {
  if (!hasExtensionRuntime() || !platform.tabs?.getCurrent) {
    return false
  }
  const tab = await platform.tabs.getCurrent()
  return tab !== undefined
}

export function useIsInTab(): boolean {
  return useSuspenseQuery({
    queryKey: ['isInTab'],
    queryFn: detectIsInTab,
    staleTime: Number.POSITIVE_INFINITY,
  }).data
}
