import type { IntegrationPolicy } from '@/common/options/integrationPolicyStore/schema'
import type { RawMediaFields } from '@/content/controller/danmaku/integration/parsing/TitleParser'
import type { MediaElements } from '../observers/MediaObserver'

export function readMediaFields(
  elements: MediaElements,
  policy: IntegrationPolicy
): RawMediaFields {
  return {
    kind: 'fields',
    title: elements.title.textContent || '',
    season: elements.season?.textContent || undefined,
    episode: elements.episode?.textContent || undefined,
    episodeTitle: elements.episodeTitle?.textContent || undefined,
    policy,
  }
}
