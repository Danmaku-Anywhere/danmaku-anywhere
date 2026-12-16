import { describe, expect, it } from 'vitest'
import type {
  StageRecord,
  TraceRun,
} from '@/content/controller/danmaku/integration/trace/useMatchingTrace'
import {
  type AutomationState,
  automationStatus,
  currentRun,
} from './automationStatus'

function record(
  stage: StageRecord['stage'],
  status: StageRecord['status'],
  reason: StageRecord['reason']
): StageRecord {
  return { stage, status, reason, startedAt: 0, detail: {} }
}

function run(stages: StageRecord[], startedAt = 10): TraceRun {
  return {
    id: 1,
    startedAt,
    cancelled: false,
    observation: [],
    attempts: [{ n: 1, trigger: 'initial', stages }],
    droppedAttempts: 0,
  }
}

const READY: AutomationState = {
  mode: 'xpath',
  hasIntegration: true,
  isPermissive: false,
  isPaused: false,
  hasVideo: true,
  observation: [],
}

describe('automationStatus', () => {
  it.each([
    [{ mode: 'manual' as const, isPaused: true }, 'off'],
    [{ hasIntegration: false, hasVideo: false }, 'notSetUp'],
    [
      { mode: 'ai' as const, hasIntegration: false, isPermissive: true },
      'tooBroad',
    ],
    [{ isPaused: true, hasVideo: false }, 'paused'],
    [{ hasVideo: false }, 'noVideo'],
    [{}, 'watching'],
  ])('reports the first thing that stops automation: %o', (state, kind) => {
    expect(automationStatus({ ...READY, ...state }).kind).toBe(kind)
  })

  it('reads AI mode without rules as ready', () => {
    const status = automationStatus({
      ...READY,
      mode: 'ai',
      hasIntegration: false,
    })
    expect(status.kind).toBe('watching')
  })

  it('counts a run as showing once its comments mount, even if saving failed', () => {
    const status = automationStatus({
      ...READY,
      run: run([
        record('match', 'ok', 'resolved'),
        record('mount', 'ok', 'mounted'),
        record('commit', 'failed', 'commitFailed'),
      ]),
    })
    expect(status.kind).toBe('showing')
  })

  it('asks for a pick while the selector waits', () => {
    const status = automationStatus({
      ...READY,
      run: run([record('match', 'waiting', 'needsSelection')]),
    })
    expect(status.kind).toBe('needsPick')
  })

  it('names the stage that failed, including one before any run', () => {
    const failedMatch = automationStatus({
      ...READY,
      run: run([record('match', 'failed', 'notFound')]),
    })
    expect(failedMatch).toMatchObject({
      kind: 'failed',
      record: { reason: 'notFound' },
    })

    const failedParse = automationStatus({
      ...READY,
      observation: [record('parse', 'failed', 'noMedia')],
    })
    expect(failedParse).toMatchObject({
      kind: 'failed',
      record: { reason: 'noMedia' },
    })
  })

  it('shows a run still in progress as running', () => {
    const status = automationStatus({
      ...READY,
      run: run([record('match', 'running', 'matching')]),
    })
    expect(status.kind).toBe('running')
  })
})

describe('currentRun', () => {
  it('drops a run from before the observer last restarted', () => {
    const old = run([], 5)
    expect(currentRun({ startedAt: 10, stages: [] }, [old])).toBeUndefined()
    expect(currentRun({ startedAt: 1, stages: [] }, [old])).toBe(old)
    expect(currentRun(undefined, [old])).toBe(old)
  })
})
