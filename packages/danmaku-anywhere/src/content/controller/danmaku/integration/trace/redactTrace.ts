import type { StageRecord, TraceRun } from './useMatchingTrace'

function redactStage(record: StageRecord) {
  const { source, strategy, seasonCount, commentCount } = record.detail
  return {
    stage: record.stage,
    status: record.status,
    reason: record.reason,
    durationMs:
      record.endedAt === undefined
        ? undefined
        : record.endedAt - record.startedAt,
    source,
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
    observation: observation.map(redactStage),
    attempts: run?.attempts.map((attempt) => ({
      n: attempt.n,
      trigger: attempt.trigger,
      stages: attempt.stages.map(redactStage),
    })),
    droppedAttempts: run?.droppedAttempts,
  }
}
