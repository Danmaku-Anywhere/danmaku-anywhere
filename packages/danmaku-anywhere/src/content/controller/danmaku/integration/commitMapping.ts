import { queryClient } from '@/common/queries/queryClient'
import { titleMappingQueryKeys } from '@/common/queries/queryKeys'
import { chromeRpcClient } from '@/common/rpcClient/background/client'
import type { CommitResult, MappingSave } from '@/common/titleMapping/commit'
import type { MediaInfo } from '@/content/controller/danmaku/integration/models/MediaInfo'
import { messageOf } from '@/content/controller/danmaku/integration/trace/messageOf'
import {
  type ReasonCode,
  useMatchingTrace,
} from '@/content/controller/danmaku/integration/trace/useMatchingTrace'

const PARSER_VERSION = 1

const REASON: Record<CommitResult['status'], ReasonCode> = {
  committed: 'committed',
  sightingRecorded: 'sightingRecorded',
  unchanged: 'mappingUnchanged',
  kept: 'mappingKeptManual',
}

function reasonOf(result: CommitResult): ReasonCode {
  if (result.status === 'kept' && result.reason === 'stale') {
    return 'mappingKeptStale'
  }
  return REASON[result.status]
}

/**
 * Saves what the match asked for once its episode is showing. A failed write
 * is recorded and otherwise ignored: the comments are already up.
 */
export async function commitMapping(
  runId: number,
  media: MediaInfo,
  save: MappingSave
) {
  const { recordStage } = useMatchingTrace.getState()
  recordStage(runId, 'commit', { status: 'running', reason: 'committing' })
  try {
    const { data } = await chromeRpcClient.titleMappingCommit(
      {
        identity: media.identity,
        displayTitle: media.title,
        year: media.year,
        link: save.kind === 'link' ? save.link : undefined,
        expectedVersion: save.expectedVersion,
        sighting: {
          host: location.hostname,
          raw: media.raw ?? { title: media.originalTitle ?? media.title },
          parsedBy: media.source ?? 'rules',
          parserVersion: PARSER_VERSION,
        },
      },
      { silent: true }
    )
    recordStage(runId, 'commit', {
      status: data.status === 'kept' ? 'skipped' : 'ok',
      reason: reasonOf(data),
    })
    if (data.status === 'committed' || data.status === 'sightingRecorded') {
      void queryClient.invalidateQueries({
        queryKey: titleMappingQueryKeys.all(),
      })
    }
  } catch (error) {
    recordStage(runId, 'commit', {
      status: 'failed',
      reason: 'commitFailed',
      detail: { error: messageOf(error) },
    })
  }
}
