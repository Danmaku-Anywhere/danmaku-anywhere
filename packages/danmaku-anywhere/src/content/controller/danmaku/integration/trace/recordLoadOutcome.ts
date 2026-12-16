import type { LoadOutcome } from '@/content/controller/common/outcomes'
import { messageOf } from './messageOf'
import { useMatchingTrace } from './useMatchingTrace'

function recordLocal(runId: number, outcome: LoadOutcome) {
  const { recordStage, cancelRun } = useMatchingTrace.getState()
  switch (outcome.status) {
    case 'mounted':
    case 'unchanged':
      recordStage(runId, 'mount', { status: 'ok', reason: 'mounted' })
      return
    case 'cancelled':
      cancelRun(runId)
      return
    case 'fetchFailed':
    case 'mountFailed':
      recordStage(runId, 'mount', {
        status: 'failed',
        reason: 'mountFailed',
        detail: { error: messageOf(outcome.error) },
      })
      return
  }
}

// Fetch and mount happen in one call, so both rows are written once it
// settles.
function recordRemote(runId: number, outcome: LoadOutcome) {
  const { recordStage, cancelRun } = useMatchingTrace.getState()
  switch (outcome.status) {
    case 'mounted':
      recordStage(runId, 'fetch', {
        status: 'ok',
        reason: 'fetched',
        detail: { commentCount: outcome.episode.commentCount },
      })
      recordStage(runId, 'mount', { status: 'ok', reason: 'mounted' })
      return
    case 'unchanged':
      recordStage(runId, 'fetch', { status: 'ok', reason: 'unchanged' })
      recordStage(runId, 'mount', { status: 'ok', reason: 'mounted' })
      return
    case 'cancelled':
      cancelRun(runId)
      return
    case 'fetchFailed':
      recordStage(runId, 'fetch', {
        status: 'failed',
        reason: 'fetchFailed',
        detail: { error: messageOf(outcome.error) },
      })
      return
    case 'mountFailed':
      recordStage(runId, 'fetch', { status: 'ok', reason: 'fetched' })
      recordStage(runId, 'mount', {
        status: 'failed',
        reason: 'mountFailed',
        detail: { error: messageOf(outcome.error) },
      })
      return
  }
}

export function recordLoadOutcome(
  runId: number,
  outcome: LoadOutcome,
  local: boolean
) {
  if (local) {
    recordLocal(runId, outcome)
    return
  }
  recordRemote(runId, outcome)
}
