import { beforeEach, describe, expect, it } from 'vitest'
import { redactTrace } from './redactTrace'
import {
  MAX_ATTEMPTS,
  MAX_RUNS,
  MAX_TEXT,
  type StageRecord,
  useMatchingTrace,
} from './useMatchingTrace'

function trace() {
  return useMatchingTrace.getState()
}

function rows(stages: StageRecord[] = []) {
  return stages.map(({ stage, status, reason }) => ({ stage, status, reason }))
}

beforeEach(() => {
  trace().reset()
})

describe('useMatchingTrace', () => {
  it('updates a stage in progress in place and starts a finished one over', () => {
    trace().observe('ai')
    trace().recordObservation('capture', { status: 'ok', reason: 'pageRead' })
    trace().recordObservation('parse', { status: 'running', reason: 'parsing' })
    trace().recordObservation('parse', { status: 'ok', reason: 'parsed' })
    expect(rows(trace().observation?.stages)).toEqual([
      { stage: 'capture', status: 'ok', reason: 'pageRead' },
      { stage: 'parse', status: 'ok', reason: 'parsed' },
    ])

    trace().recordObservation('capture', { status: 'ok', reason: 'pageRead' })
    expect(rows(trace().observation?.stages)).toEqual([
      { stage: 'capture', status: 'ok', reason: 'pageRead' },
    ])
  })

  it('blames an error on capture until the page has been read', () => {
    trace().observe('xpath')
    trace().recordObservationError('bad xpath')
    expect(rows(trace().observation?.stages)).toEqual([
      { stage: 'capture', status: 'failed', reason: 'captureFailed' },
    ])

    trace().recordObservation('capture', { status: 'ok', reason: 'nodesFound' })
    trace().recordObservationError('no title')
    expect(rows(trace().observation?.stages)).toEqual([
      { stage: 'capture', status: 'ok', reason: 'nodesFound' },
      { stage: 'parse', status: 'failed', reason: 'parseFailed' },
    ])
  })

  it('keeps the latest runs and attempts within their limits', () => {
    trace().observe('xpath')
    for (let id = 1; id <= MAX_RUNS + 2; id++) {
      trace().beginRun(id)
    }
    expect(trace().runs.map((run) => run.id)).toEqual(
      Array.from({ length: MAX_RUNS }, (_, i) => i + 3)
    )

    const runId = MAX_RUNS + 2
    for (let i = 0; i < MAX_ATTEMPTS + 3; i++) {
      trace().beginAttempt(runId, { season: `Season ${i}` })
    }
    const run = trace().runs.at(-1)
    expect(run?.attempts.map((attempt) => attempt.n)).toEqual(
      Array.from({ length: MAX_ATTEMPTS }, (_, i) => i + 4)
    )
    expect(run?.droppedAttempts).toBe(3)
  })

  it('keeps one row for an error the page reports on every poll', () => {
    trace().observe('xpath')
    trace().recordObservationError('bad xpath')
    const first = trace().observation?.stages[0]
    trace().recordObservationError('bad xpath')

    expect(trace().observation?.stages).toHaveLength(1)
    expect(trace().observation?.stages[0]).toMatchObject({
      startedAt: first?.startedAt,
      detail: { source: 'xpath', error: 'bad xpath' },
    })
  })

  it('ignores writes to a run once it is cancelled', () => {
    trace().observe('xpath')
    trace().beginRun(1)
    trace().beginAttempt(1)
    trace().recordStage(1, 'fetch', { status: 'running', reason: 'fetching' })
    trace().cancelRun(1)
    trace().recordStage(1, 'fetch', { status: 'ok', reason: 'fetched' })
    trace().recordStage(1, 'mount', { status: 'ok', reason: 'mounted' })
    trace().beginAttempt(1, { season: 'Season 2' })

    expect(trace().runs[0].attempts).toHaveLength(1)
    expect(rows(trace().runs[0].attempts[0].stages)).toEqual([
      { stage: 'fetch', status: 'cancelled', reason: 'fetching' },
    ])
  })

  it('shortens long text before keeping it', () => {
    trace().observe('xpath')
    trace().recordObservation('parse', {
      status: 'ok',
      reason: 'parsed',
      detail: { media: 'x'.repeat(MAX_TEXT * 2) },
    })
    expect(trace().observation?.stages[1].detail.media).toHaveLength(MAX_TEXT)
  })

  it('leaves no title, episode name or error in the copied trace', () => {
    trace().observe('xpath')
    trace().recordObservation('parse', {
      status: 'ok',
      reason: 'parsed',
      detail: { media: 'SECRET-MEDIA' },
    })
    trace().beginRun(1)
    trace().beginAttempt(1, { season: 'SECRET-SEASON' })
    trace().recordStage(1, 'match', {
      status: 'ok',
      reason: 'resolved',
      detail: { strategy: 'search', episode: 'SECRET-EPISODE' },
    })
    trace().recordStage(1, 'fetch', {
      status: 'failed',
      reason: 'fetchFailed',
      detail: { error: 'SECRET-ERROR' },
    })

    const copied = JSON.stringify(
      redactTrace(trace().observation?.stages ?? [], trace().runs[0])
    )
    expect(copied).not.toMatch(/SECRET/)
    expect(copied).toContain('"strategy":"search"')
    expect(copied).toContain('"reason":"fetchFailed"')
    expect(copied).toContain('"schema":1')
  })
})
