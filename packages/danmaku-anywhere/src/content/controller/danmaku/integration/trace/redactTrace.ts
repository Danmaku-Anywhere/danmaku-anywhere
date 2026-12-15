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
 * The part of a run that is safe to paste into a bug report: what happened
 * and how long it took, without titles, episode names or error messages.
 */
export function redactTrace(run: TraceRun) {
  return {
    schema: 1,
    mode: run.mode,
    observation: run.observation.map(redactStage),
    attempts: run.attempts.map((attempt) => ({
      n: attempt.n,
      trigger: attempt.trigger,
      stages: attempt.stages.map(redactStage),
    })),
    droppedAttempts: run.droppedAttempts,
  }
}
