import type { LoadOutcome } from '@/content/controller/common/outcomes'
import { useMatchingTrace } from './useMatchingTrace'

function messageOf(error: unknown) {
  return error instanceof Error ? error.message : String(error)
}

// Fetch and mount happen in one call, so both rows are written once it
// settles. A local episode has no fetch: its row was already written as
// skipped.
export function recordLoadOutcome(
  runId: number,
  outcome: LoadOutcome,
  local: boolean
) {
  const { recordStage, cancelRun } = useMatchingTrace.getState()

  function fetched(detail = {}) {
    if (!local) {
      recordStage(runId, 'fetch', { status: 'ok', reason: 'fetched', detail })
    }
  }

  switch (outcome.status) {
    case 'mounted':
      fetched({ commentCount: outcome.episode.commentCount })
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
      fetched()
      recordStage(runId, 'mount', {
        status: 'failed',
        reason: 'mountFailed',
        detail: { error: messageOf(outcome.error) },
      })
      return
  }
}
