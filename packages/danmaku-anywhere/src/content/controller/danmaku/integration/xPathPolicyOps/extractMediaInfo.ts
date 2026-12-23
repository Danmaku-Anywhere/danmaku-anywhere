import type { IntegrationPolicy } from '@/common/options/integrationPolicyStore/schema'
import { MediaInfo } from '@/content/controller/danmaku/integration/models/MediaInfo'
import { parseMediaFields } from '@/content/controller/danmaku/integration/parsing/parseMediaFields'
import type { MediaElements } from '../observers/MediaObserver'
import { readMediaFields } from './readMediaFields'

type MediaExtractionResult =
  | {
      success: true
      mediaInfo: MediaInfo
    }
  | {
      success: false
      error: string
    }

export function extractMediaInfo(
  elements: MediaElements,
  policy: IntegrationPolicy
): MediaExtractionResult {
  const result = parseMediaFields(readMediaFields(elements, policy))
  if (!result.success) {
    return result
  }
  return { success: true, mediaInfo: MediaInfo.fromParsed(result.data) }
}
