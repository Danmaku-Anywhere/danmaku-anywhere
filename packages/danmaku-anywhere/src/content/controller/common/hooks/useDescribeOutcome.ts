import { useEventCallback } from '@mui/material'
import { useTranslation } from 'react-i18next'
import type {
  Severity,
  ToastOptions,
} from '@/common/components/Toast/toastStore'
import { describeKeptStored } from '@/common/danmaku/describeKeptStored'
import { episodeToString, isSourceEpisode } from '@/common/danmaku/utils'
import { useProviderConfig } from '@/common/options/providerConfig/useProviderConfig'
import { findSourceName } from '@/common/options/providerConfig/utils'
import { describeAttempts } from '@/common/providers/describeAttempts'
import type { EpisodeOutcome } from '@/content/controller/common/outcomes'
import { PopupTab, usePopup } from '@/content/controller/store/popupStore'
import { describeMountError } from './mountError'
import { useDescribeSourceError } from './useDescribeSourceError'

export interface OutcomeMessage {
  severity: Severity
  message: string
  action?: Pick<ToastOptions, 'actionFn' | 'actionLabel'>
}

interface DescribeOptions {
  refreshed?: boolean
  name?: string
  onRefresh?: () => void
}

type MountedOutcome = Extract<EpisodeOutcome, { status: 'mounted' }>
type NotFoundOutcome = Extract<EpisodeOutcome, { status: 'notFound' }>

export function useDescribeOutcome() {
  const { t } = useTranslation()
  const { configs } = useProviderConfig()
  const describeSourceError = useDescribeSourceError()

  const searchAction = () => {
    return {
      actionFn: () => usePopup.getState().open({ tab: PopupTab.Search }),
      actionLabel: t('integration.alert.openSearch', 'Open search page'),
    }
  }

  const describeMounted = (
    { episode, attempts }: MountedOutcome,
    name: string
  ): string => {
    const count = episode.commentCount
    const source =
      attempts && isSourceEpisode(episode)
        ? findSourceName(configs, episode.season.providerConfigId)
        : undefined
    if (attempts === undefined || source === undefined) {
      return t(
        'danmaku.alert.mounted',
        'Mounted {{name}}: {{count}} comments',
        { name, count }
      )
    }
    const mounted = t(
      'danmaku.alert.mountedFrom',
      'Mounted {{name}}: {{count}} comments from {{source}}',
      { name, count, source }
    )
    if (attempts.length === 0) {
      return mounted
    }
    return `${mounted} (${describeAttempts(attempts, configs)})`
  }

  const describeNotFound = ({ title, attempts }: NotFoundOutcome): string => {
    const [only] = attempts
    const isPlainMiss =
      only === undefined ||
      only.reason === 'noMatch' ||
      only.reason === 'noEpisode'
    if (attempts.length <= 1 && isPlainMiss) {
      return t(
        'integration.alert.noEpisodeFound',
        'No episode found for {{title}}',
        { title }
      )
    }
    const reasons = describeAttempts(attempts, configs)
    if (attempts.length === 1) {
      return reasons
    }
    return t(
      'integration.alert.noDanmakuFound',
      'No danmaku found for {{title}}: {{reasons}}',
      { title, reasons }
    )
  }

  return useEventCallback(
    (
      outcome: EpisodeOutcome,
      { refreshed = false, name: displayName, onRefresh }: DescribeOptions = {}
    ): OutcomeMessage | undefined => {
      switch (outcome.status) {
        case 'cancelled':
          return undefined
        case 'mounted': {
          const name = displayName ?? episodeToString(outcome.episode)
          const count = outcome.episode.commentCount
          return {
            severity: 'success',
            message: refreshed
              ? t(
                  'danmaku.alert.refreshed',
                  'Refreshed {{name}}: {{count}} comments',
                  { name, count }
                )
              : describeMounted(outcome, name),
            action:
              onRefresh && !refreshed && isSourceEpisode(outcome.episode)
                ? {
                    actionFn: onRefresh,
                    actionLabel: t('danmaku.refresh', 'Refresh Danmaku'),
                  }
                : undefined,
          }
        }
        case 'unchanged':
          return {
            severity: 'warning',
            message: describeKeptStored(outcome.keptStored),
          }
        case 'mountFailed':
          return {
            severity: 'error',
            message: describeMountError(outcome.error),
          }
        case 'fetchFailed': {
          const message = describeSourceError({
            error: outcome.error,
            describeFailure: (reason) =>
              t(
                'danmaku.alert.fetchError',
                'Failed to fetch danmaku: {{message}}',
                { message: reason }
              ),
            providerConfigId: outcome.providerConfigId,
          })
          return { severity: 'error', message, action: searchAction() }
        }
        case 'matchFailed': {
          const message = describeSourceError({
            error: outcome.error,
            describeFailure: (reason) =>
              t(
                'integration.alert.matchError',
                'Failed to match episode: {{message}}',
                { message: reason }
              ),
          })
          return { severity: 'error', message, action: searchAction() }
        }
        case 'notFound':
          return {
            severity: 'error',
            message: describeNotFound(outcome),
            action: searchAction(),
          }
      }
    }
  )
}
