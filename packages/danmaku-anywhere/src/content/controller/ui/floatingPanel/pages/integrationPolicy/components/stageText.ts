import type { TFunction } from 'i18next'
import { MATCHING_STRATEGY_LABEL } from '@/common/anime/MatchingStrategyType'
import type {
  StageRecord,
  TraceStage,
} from '@/content/controller/danmaku/integration/trace/useMatchingTrace'

export function stageLabel(t: TFunction, stage: TraceStage) {
  switch (stage) {
    case 'capture':
      return t('integration.trace.stage.capture', 'Read page')
    case 'parse':
      return t('integration.trace.stage.parse', 'Parse title')
    case 'selection':
      return t('integration.trace.stage.selection', 'Pick season')
    case 'match':
      return t('integration.trace.stage.match', 'Find episode')
    case 'fetch':
      return t('integration.trace.stage.fetch', 'Fetch comments')
    case 'mount':
      return t('integration.trace.stage.mount', 'Show comments')
    case 'commit':
      return t('integration.trace.stage.commit', 'Save title mapping')
  }
}

export function stageSummary(t: TFunction, record: StageRecord) {
  const { detail } = record
  if (record.status === 'cancelled') {
    return t('integration.trace.reason.cancelled', 'Stopped, the page moved on')
  }
  switch (record.reason) {
    case 'waitingForNodes':
      return t(
        'integration.trace.reason.waitingForNodes',
        'Waiting for the title elements to appear'
      )
    case 'waitingForPage':
      return t(
        'integration.trace.reason.waitingForPage',
        'Waiting for the page to settle'
      )
    case 'nodesFound':
      return t(
        'integration.trace.reason.nodesFound',
        'Found the title elements'
      )
    case 'pageRead':
      return t('integration.trace.reason.pageRead', 'Read the page')
    case 'captureFailed':
      return t(
        'integration.trace.reason.captureFailed',
        'Could not read the page: {{error}}',
        {
          error: detail.error,
        }
      )
    case 'parsing':
      return t('integration.trace.reason.parsing', 'AI is reading the title')
    case 'parsed':
      return detail.media
    case 'parseFailed':
      return t(
        'integration.trace.reason.parseFailed',
        'Could not parse the title: {{error}}',
        { error: detail.error }
      )
    case 'noMedia':
      return t('integration.trace.reason.noMedia', 'No show found on the page')
    case 'seasonPicked':
      return detail.season
    case 'matching':
      return t('integration.trace.reason.matching', 'Looking up the episode')
    case 'resolved':
      if (detail.season) {
        return `${detail.season} · ${detail.episode}`
      }
      return detail.episode
    case 'needsSelection':
      return t(
        'integration.trace.reason.needsSelection',
        '{{count}} seasons could match, pick one',
        { count: detail.seasonCount }
      )
    case 'seasonsOffered':
      return t(
        'integration.trace.reason.seasonsOffered',
        '{{count}} seasons could match',
        { count: detail.seasonCount }
      )
    case 'notFound':
      return t('integration.trace.reason.notFound', 'No matching episode found')
    case 'matchFailed':
      return t(
        'integration.trace.reason.matchFailed',
        'The lookup failed: {{error}}',
        { error: detail.error }
      )
    case 'fetching':
      return t('integration.trace.reason.fetching', 'Fetching comments')
    case 'fetched':
      return t('integration.trace.reason.fetched', '{{count}} comments', {
        count: detail.commentCount,
      })
    case 'unchanged':
      return t(
        'integration.trace.reason.unchanged',
        'Stored comments are already the latest'
      )
    case 'localEpisode':
      return t(
        'integration.trace.reason.localEpisode',
        'Local file, nothing to fetch'
      )
    case 'fetchFailed':
      return t(
        'integration.trace.reason.fetchFailed',
        'Fetching failed: {{error}}',
        { error: detail.error }
      )
    case 'mounting':
      return t(
        'integration.trace.reason.mounting',
        'Sending comments to the player'
      )
    case 'mounted':
      return t('integration.trace.reason.mounted', 'Comments are showing')
    case 'mountFailed':
      return t(
        'integration.trace.reason.mountFailed',
        'The player did not take the comments: {{error}}',
        { error: detail.error }
      )
    case 'committing':
      return t('integration.trace.reason.committing', 'Saving')
    case 'committed':
      return t(
        'integration.trace.reason.committed',
        'Saved, so later episodes match straight away'
      )
    case 'sightingRecorded':
      return t(
        'integration.trace.reason.sightingRecorded',
        'Noted where this title was seen'
      )
    case 'mappingUnchanged':
      return t('integration.trace.reason.mappingUnchanged', 'Already saved')
    case 'mappingKeptManual':
      return t(
        'integration.trace.reason.mappingKeptManual',
        'Kept the mapping you saved by hand'
      )
    case 'mappingKeptStale':
      return t(
        'integration.trace.reason.mappingKeptStale',
        'Not saved, the mapping changed while matching'
      )
    case 'commitFailed':
      return t(
        'integration.trace.reason.commitFailed',
        'Could not save the mapping: {{error}}',
        { error: detail.error }
      )
  }
}

export function stageBranch(t: TFunction, record: StageRecord) {
  const { source, parser, strategy } = record.detail
  if (strategy) {
    return MATCHING_STRATEGY_LABEL[strategy]()
  }
  if (parser === 'ai' || source === 'ai') {
    return t('integration.trace.parser.ai', 'AI')
  }
  if (parser === 'rules' || source === 'xpath') {
    return t('integration.trace.parser.rules', 'Rules')
  }
  return undefined
}
