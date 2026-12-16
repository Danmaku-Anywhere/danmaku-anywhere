import { current } from 'immer'
import { create } from 'zustand'
import { immer } from 'zustand/middleware/immer'
import type { MatchingStrategyType } from '@/common/anime/MatchingStrategyType'
import type { ParserKind } from '@/content/controller/danmaku/integration/parsing/TitleParser'

export type TraceStage =
  | 'capture'
  | 'parse'
  | 'selection'
  | 'match'
  | 'fetch'
  | 'mount'
  | 'commit'

export type StageStatus =
  | 'running'
  | 'waiting'
  | 'ok'
  | 'skipped'
  | 'failed'
  | 'cancelled'

export type ReasonCode =
  | 'waitingForNodes'
  | 'waitingForPage'
  | 'nodesFound'
  | 'pageRead'
  | 'captureFailed'
  | 'parsing'
  | 'parsed'
  | 'parseFailed'
  | 'noMedia'
  | 'seasonPicked'
  | 'matching'
  | 'resolved'
  | 'needsSelection'
  | 'seasonsOffered'
  | 'notFound'
  | 'matchFailed'
  | 'fetching'
  | 'fetched'
  | 'unchanged'
  | 'localEpisode'
  | 'fetchFailed'
  | 'mounting'
  | 'mounted'
  | 'mountFailed'
  | 'committing'
  | 'committed'
  | 'sightingRecorded'
  | 'mappingUnchanged'
  | 'mappingKeptManual'
  | 'mappingKeptStale'
  | 'commitFailed'

export type TraceMode = 'xpath' | 'ai'

// Titles, episode names and error messages can name what the user is
// watching. They are shown in the panel but never leave it.
export interface StageDetail {
  source?: TraceMode
  parser?: ParserKind
  strategy?: MatchingStrategyType
  seasonCount?: number
  commentCount?: number
  media?: string
  season?: string
  episode?: string
  error?: string
}

export interface StageRecord {
  stage: TraceStage
  status: StageStatus
  reason: ReasonCode
  startedAt: number
  endedAt?: number
  detail: StageDetail
}

export interface TraceAttempt {
  n: number
  trigger: 'initial' | 'picked'
  stages: StageRecord[]
}

interface Observation {
  startedAt: number
  stages: StageRecord[]
}

export interface TraceRun {
  id: number
  startedAt: number
  cancelled: boolean
  observation: StageRecord[]
  attempts: TraceAttempt[]
  droppedAttempts: number
}

interface StageUpdate {
  status: StageStatus
  reason: ReasonCode
  detail?: StageDetail
}

export const MAX_RUNS = 10
export const MAX_ATTEMPTS = 8
export const MAX_TEXT = 256

const UNFINISHED: StageStatus[] = ['running', 'waiting']

function isFinished(status: StageStatus) {
  return !UNFINISHED.includes(status)
}

function clip(text: string | undefined) {
  if (text === undefined || text.length <= MAX_TEXT) {
    return text
  }
  return `${text.slice(0, MAX_TEXT - 1)}…`
}

function clipDetail(detail: StageDetail = {}): StageDetail {
  return {
    ...detail,
    media: clip(detail.media),
    season: clip(detail.season),
    episode: clip(detail.episode),
    error: clip(detail.error),
  }
}

// Updates the stage's latest record while it is the last one written, so a
// stage moving from running to ok stays one row; a stage that comes round
// again after another stage gets a row of its own.
function writeStage(
  stages: StageRecord[],
  stage: TraceStage,
  update: StageUpdate,
  now: number
) {
  const last = stages.at(-1)
  const record =
    last?.stage === stage
      ? last
      : {
          stage,
          startedAt: now,
          status: update.status,
          reason: update.reason,
          detail: {},
        }
  if (record !== last) {
    stages.push(record)
  }
  record.status = update.status
  record.reason = update.reason
  record.detail = { ...record.detail, ...clipDetail(update.detail) }
  record.endedAt = isFinished(update.status) ? now : undefined
}

// The observation reads capture then parse. A stage still in progress is
// updated in place; a finished one starts over, dropping what came after it.
function writeObservation(
  stages: StageRecord[],
  stage: 'capture' | 'parse',
  update: StageUpdate,
  now: number
) {
  const index = stages.findIndex((record) => record.stage === stage)
  if (index !== -1) {
    const existing = stages[index]
    // XPath discovery reports the same error on every poll.
    const sameFailure =
      existing.status === 'failed' && existing.reason === update.reason
    const keep = !isFinished(existing.status) || sameFailure
    stages.splice(keep ? index + 1 : index)
  }
  writeStage(stages, stage, update, now)
}

function cancelUnfinished(stages: StageRecord[], now: number) {
  for (const record of stages) {
    if (!isFinished(record.status)) {
      record.status = 'cancelled'
      record.endedAt = now
    }
  }
}

function runningParse(observation: Observation | undefined) {
  const parse = observation?.stages.find((record) => record.stage === 'parse')
  return parse?.status === 'running' ? parse : undefined
}

interface MatchingTraceState {
  observation?: Observation
  runs: TraceRun[]

  observe: (mode: TraceMode) => void
  stopObserving: () => void
  recordObservation: (stage: 'capture' | 'parse', update: StageUpdate) => void
  recordObservationError: (message: string) => void
  endParsing: () => void
  cancelParsing: () => void
  beginRun: (runId: number) => void
  beginAttempt: (runId: number, picked?: { season: string }) => void
  recordStage: (runId: number, stage: TraceStage, update: StageUpdate) => void
  cancelRun: (runId: number) => void
  reset: () => void
}

/** What the integration did for each episode, shown in the floating panel. */
export const useMatchingTrace = create<MatchingTraceState>()(
  immer((set) => ({
    observation: undefined,
    runs: [],

    observe: (mode) =>
      set((state) => {
        const now = Date.now()
        const observation: Observation = { startedAt: now, stages: [] }
        writeStage(
          observation.stages,
          'capture',
          {
            status: 'waiting',
            reason: mode === 'xpath' ? 'waitingForNodes' : 'waitingForPage',
            detail: { source: mode },
          },
          now
        )
        state.observation = observation
      }),

    stopObserving: () =>
      set((state) => {
        state.observation = undefined
      }),

    recordObservation: (stage, update) =>
      set((state) => {
        if (!state.observation) {
          return
        }
        writeObservation(state.observation.stages, stage, update, Date.now())
      }),

    recordObservationError: (message) =>
      set((state) => {
        if (!state.observation) {
          return
        }
        const stages = state.observation.stages
        const captured = stages.some(
          (record) => record.stage === 'capture' && record.status === 'ok'
        )
        writeObservation(
          stages,
          captured ? 'parse' : 'capture',
          {
            status: 'failed',
            reason: captured ? 'parseFailed' : 'captureFailed',
            detail: { error: message },
          },
          Date.now()
        )
      }),

    endParsing: () =>
      set((state) => {
        const parse = runningParse(state.observation)
        if (parse) {
          parse.status = 'failed'
          parse.reason = 'noMedia'
          parse.endedAt = Date.now()
        }
      }),

    cancelParsing: () =>
      set((state) => {
        const parse = runningParse(state.observation)
        if (parse) {
          parse.status = 'cancelled'
          parse.endedAt = Date.now()
        }
      }),

    beginRun: (runId) =>
      set((state) => {
        const observation = state.observation
        if (!observation) {
          return
        }
        state.runs.push({
          id: runId,
          startedAt: Date.now(),
          cancelled: false,
          observation: current(observation.stages),
          attempts: [],
          droppedAttempts: 0,
        })
        if (state.runs.length > MAX_RUNS) {
          state.runs.splice(0, state.runs.length - MAX_RUNS)
        }
      }),

    beginAttempt: (runId, picked) =>
      set((state) => {
        const run = state.runs.find((r) => r.id === runId)
        if (!run || run.cancelled) {
          return
        }
        const now = Date.now()
        const previous = run.attempts.at(-1)
        for (const record of previous?.stages ?? []) {
          if (record.reason === 'needsSelection') {
            record.status = 'ok'
            record.reason = 'seasonsOffered'
            record.endedAt = now
          }
        }
        const attempt: TraceAttempt = {
          n: (previous?.n ?? 0) + 1,
          trigger: picked ? 'picked' : 'initial',
          stages: [],
        }
        if (picked) {
          writeStage(
            attempt.stages,
            'selection',
            {
              status: 'ok',
              reason: 'seasonPicked',
              detail: { season: picked.season },
            },
            now
          )
        }
        run.attempts.push(attempt)
        if (run.attempts.length > MAX_ATTEMPTS) {
          run.attempts.shift()
          run.droppedAttempts += 1
        }
      }),

    recordStage: (runId, stage, update) =>
      set((state) => {
        const run = state.runs.find((r) => r.id === runId)
        const attempt = run?.attempts.at(-1)
        if (!attempt || run?.cancelled) {
          return
        }
        writeStage(attempt.stages, stage, update, Date.now())
      }),

    cancelRun: (runId) =>
      set((state) => {
        const run = state.runs.find((r) => r.id === runId)
        if (!run) {
          return
        }
        run.cancelled = true
        const now = Date.now()
        for (const attempt of run.attempts) {
          cancelUnfinished(attempt.stages, now)
        }
      }),

    reset: () =>
      set((state) => {
        state.observation = undefined
        state.runs = []
      }),
  }))
)
