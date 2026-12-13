import type { ExtensionRuntimeApi } from '@/common/platform/ExtensionRuntimeApi'

export function getSelfDomain(
  runtime: Pick<ExtensionRuntimeApi, 'getURL' | 'id'>
) {
  const url = runtime.getURL('')
  try {
    return new URL(url).host
  } catch (e) {
    console.error('Failed to get self domain', e)
    return runtime.id
  }
}
