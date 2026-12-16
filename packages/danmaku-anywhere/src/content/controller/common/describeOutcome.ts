import type {
  Severity,
  ToastOptions,
} from '@/common/components/Toast/toastStore'
import { describeKeptStored } from '@/common/danmaku/describeKeptStored'
import { episodeToString, isSourceEpisode } from '@/common/danmaku/utils'
import { i18n } from '@/common/localization/i18n'
import type { ProviderConfig } from '@/common/options/providerConfig/schema'
import { findSourceName } from '@/common/options/providerConfig/utils'
import { describeSourceError } from '@/common/providers/describeSourceError'
import { isUnreachableError } from '@/common/providers/SourceError'
import type { EpisodeOutcome } from '@/content/controller/common/outcomes'
import { PopupTab, usePopup } from '@/content/controller/store/popupStore'
import { describeMountError } from './hooks/mountError'

export interface OutcomeMessage {
  severity: Severity
  message: string
  action?: Pick<ToastOptions, 'actionFn' | 'actionLabel'>
}

export interface DescribeOptions {
  refreshed?: boolean
  name?: string
  onRefresh?: () => void
}

interface SourceFailure {
  error: unknown
  describeFailure: (reason: string) => string
  providerConfigId?: string
}

function describeSourceFailure(
  { error, describeFailure, providerConfigId }: SourceFailure,
  sources: ProviderConfig[]
): string {
  if (!isUnreachableError(error)) {
    return describeFailure(describeSourceError(error))
  }
  const source = findSourceName(sources, providerConfigId)
  if (source === undefined) {
    return i18n.t(
      'integration.alert.sourceUnreachableUnnamed',
      "Couldn't reach the danmaku source"
    )
  }
  return i18n.t(
    'integration.alert.sourceUnreachable',
    "Couldn't reach {{source}}",
    { source }
  )
}

function searchAction() {
  return {
    actionFn: () => usePopup.getState().open({ tab: PopupTab.Search }),
    actionLabel: i18n.t('integration.alert.openSearch', 'Open search page'),
  }
}

function mountedMessage(
  outcome: Extract<EpisodeOutcome, { status: 'mounted' }>,
  { refreshed = false, name: displayName, onRefresh }: DescribeOptions
): OutcomeMessage {
  const name = displayName ?? episodeToString(outcome.episode)
  const count = outcome.episode.commentCount
  if (refreshed) {
    return {
      severity: 'success',
      message: i18n.t(
        'danmaku.alert.refreshed',
        'Refreshed {{name}}: {{count}} comments',
        { name, count }
      ),
    }
  }
  const message = i18n.t(
    'danmaku.alert.mounted',
    'Mounted {{name}}: {{count}} comments',
    { name, count }
  )
  if (!onRefresh || !isSourceEpisode(outcome.episode)) {
    return { severity: 'success', message }
  }
  return {
    severity: 'success',
    message,
    action: {
      actionFn: onRefresh,
      actionLabel: i18n.t('danmaku.refresh', 'Refresh Danmaku'),
    },
  }
}

/**
 * The toast for what loading an episode came to. `sources` names the source
 * in a message about one that could not be reached.
 */
export function describeOutcome(
  outcome: EpisodeOutcome,
  options: DescribeOptions,
  sources: ProviderConfig[]
): OutcomeMessage | undefined {
  switch (outcome.status) {
    case 'cancelled':
      return undefined
    case 'mounted':
      return mountedMessage(outcome, options)
    case 'unchanged':
      return {
        severity: 'warning',
        message: describeKeptStored(outcome.keptStored),
      }
    case 'mountFailed':
      return { severity: 'error', message: describeMountError(outcome.error) }
    case 'fetchFailed': {
      const message = describeSourceFailure(
        {
          error: outcome.error,
          describeFailure: (reason) =>
            i18n.t(
              'danmaku.alert.fetchError',
              'Failed to fetch danmaku: {{message}}',
              { message: reason }
            ),
          providerConfigId: outcome.providerConfigId,
        },
        sources
      )
      return { severity: 'error', message, action: searchAction() }
    }
    case 'matchFailed': {
      const message = describeSourceFailure(
        {
          error: outcome.error,
          describeFailure: (reason) =>
            i18n.t(
              'integration.alert.matchError',
              'Failed to match episode: {{message}}',
              { message: reason }
            ),
        },
        sources
      )
      return { severity: 'error', message, action: searchAction() }
    }
    case 'notFound':
      return {
        severity: 'error',
        message: i18n.t(
          'integration.alert.noEpisodeFound',
          'No episode found for {{title}}',
          { title: outcome.title }
        ),
        action: searchAction(),
      }
  }
}
