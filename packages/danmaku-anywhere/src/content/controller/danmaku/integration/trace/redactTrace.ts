import { EXTENSION_VERSION } from '@/common/constants'
import type { StageRecord, TraceRun } from './useMatchingTrace'

const TRACE_SCHEMA_VERSION = 1

function redactStage(record: StageRecord) {
  const { source, parser, strategy, seasonCount, commentCount } = record.detail
  return {
    stage: record.stage,
    status: record.status,
    reason: record.reason,
    durationMs:
      record.endedAt === undefined
        ? undefined
        : record.endedAt - record.startedAt,
    source,
    parser,
    strategy,
    seasonCount,
    commentCount,
  }
}

/**
 * The part of a trace that is safe to paste into a bug report: what happened
 * and how long it took, without titles, episode names or error messages.
 */
export function redactTrace(observation: StageRecord[], run?: TraceRun) {
  return {
    schema: TRACE_SCHEMA_VERSION,
    extensionVersion: EXTENSION_VERSION,
    observation: observation.map(redactStage),
    attempts: run?.attempts.map((attempt) => ({
      n: attempt.n,
      trigger: attempt.trigger,
      stages: attempt.stages.map(redactStage),
    })),
    droppedAttempts: run?.droppedAttempts,
  }
}
