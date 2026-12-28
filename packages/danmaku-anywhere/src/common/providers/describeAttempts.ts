import type { SourceAttempt } from '@/common/anime/dto'
import { i18n } from '@/common/localization/i18n'
import type { ProviderConfig } from '@/common/options/providerConfig/schema'
import { findSourceName } from '@/common/options/providerConfig/utils'
import { formatRetryTime } from './formatRetryTime'

function describeAttempt(
  { reason, retryAt }: SourceAttempt,
  source: string
): string {
  switch (reason) {
    case 'noMatch':
      return i18n.t(
        'integration.attempt.noMatch',
        '{{source}} has no sure match for this show',
        { source }
      )
    case 'noEpisode':
      return i18n.t(
        'integration.attempt.noEpisode',
        '{{source}} does not have this episode',
        { source }
      )
    case 'noComments':
      return i18n.t(
        'integration.attempt.noComments',
        '{{source}} has no comments for this episode',
        { source }
      )
    case 'busy':
      if (retryAt === undefined) {
        return i18n.t('integration.attempt.busy', '{{source}} is busy', {
          source,
        })
      }
      return i18n.t(
        'integration.attempt.busyUntil',
        '{{source}} is busy until {{time}}',
        { source, time: formatRetryTime(retryAt) }
      )
    case 'refused':
      return i18n.t(
        'integration.attempt.refused',
        "{{source}} can't fetch this right now",
        { source }
      )
    case 'unreachable':
      return i18n.t(
        'integration.alert.sourceUnreachable',
        "Couldn't reach {{source}}",
        { source }
      )
    case 'failed':
      return i18n.t(
        'integration.attempt.failed',
        '{{source}} ran into a problem',
        { source }
      )
  }
}

/** One plain sentence part per source that gave no comments, in order. */
export function describeAttempts(
  attempts: SourceAttempt[],
  configs: ProviderConfig[]
): string {
  return attempts
    .flatMap((attempt) => {
      const source = findSourceName(configs, attempt.providerConfigId)
      return source === undefined ? [] : [describeAttempt(attempt, source)]
    })
    .join(i18n.t('integration.attempt.separator', '; '))
}
