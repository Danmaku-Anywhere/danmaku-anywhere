import { i18n } from '@/common/localization/i18n'
import { formatRetryTime } from './formatRetryTime'
import { getSourceError, isUnreachableError } from './SourceError'

export function describeSourceError(error: unknown): string {
  const sourceError = getSourceError(error)
  switch (sourceError?.problem) {
    case 'sourceRemoved':
      return i18n.t(
        'anime.sourceRemovedTooltip',
        'This source has been deleted.'
      )
    case 'sourceUnavailable':
      return i18n.t(
        'providers.error.sourceUnavailable',
        "{{name}} can't be used right now",
        { name: sourceError.sourceName }
      )
    case 'sourceBusy':
      return i18n.t(
        'providers.error.sourceBusy',
        '{{name}} is getting too many requests right now. Try again after {{time}}.',
        {
          name: sourceError.sourceName,
          time: formatRetryTime(sourceError.retryAt ?? Date.now()),
        }
      )
    case 'requestRefused':
      return i18n.t(
        'providers.error.requestRefused',
        "{{name}} can't fetch this right now. Other shows and episodes may still work.",
        { name: sourceError.sourceName }
      )
    case 'noComments':
      return i18n.t(
        'integration.attempt.noComments',
        '{{source}} has no comments for this episode',
        { source: sourceError.sourceName }
      )
    case 'noUrlParser':
      return i18n.t('searchPage.parse.noSource', 'No source can read this link')
    case 'searchUnsupported':
      return i18n.t(
        'providers.error.searchUnsupported',
        '{{name}} cannot search',
        { name: sourceError.sourceName }
      )
    case 'episodesUnsupported':
      return i18n.t(
        'providers.error.episodesUnsupported',
        '{{name}} cannot list episodes',
        { name: sourceError.sourceName }
      )
    case 'danmakuUnsupported':
      return i18n.t(
        'providers.error.danmakuUnsupported',
        '{{name}} cannot fetch danmaku',
        { name: sourceError.sourceName }
      )
    case 'seasonRefreshUnsupported':
      return i18n.t(
        'providers.error.seasonRefreshUnsupported',
        '{{name}} cannot refresh season details',
        { name: sourceError.sourceName }
      )
    default:
      if (isUnreachableError(error)) {
        return i18n.t(
          'integration.alert.sourceUnreachableUnnamed',
          "Couldn't reach the danmaku source"
        )
      }
      return error instanceof Error ? error.message : String(error)
  }
}
