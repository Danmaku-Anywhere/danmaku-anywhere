import { platform } from '@/common/platform/platform'

export function getSelfDomain() {
  const url = platform.runtime.getURL('')
  try {
    return new URL(url).host
  } catch (e) {
    console.error('Failed to get self domain', e)
    return platform.runtime.id
  }
}
