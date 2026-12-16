import type { AutomationMode } from '@/common/options/mountConfig/schema'
import type {
  StageRecord,
  TraceRun,
} from '@/content/controller/danmaku/integration/trace/useMatchingTrace'

export type AutomationStatus =
  | { kind: 'off' }
  | { kind: 'notSetUp' }
  | { kind: 'tooBroad' }
  | { kind: 'paused' }
  | { kind: 'noVideo' }
  | { kind: 'watching' }
  | { kind: 'running' }
  | { kind: 'needsPick'; record: StageRecord }
  | { kind: 'showing' }
  | { kind: 'failed'; record: StageRecord }
  | { kind: 'stopped' }

export interface AutomationState {
  mode: AutomationMode
  hasIntegration: boolean
  isPermissive: boolean
  isPaused: boolean
  hasVideo: boolean
  observation: StageRecord[]
  run?: TraceRun
}

interface ObservationWindow {
  startedAt: number
  stages: StageRecord[]
}

/**
 * The run that belongs to what the page shows now. A run that started before
 * the observer last restarted was for another video.
 */
export function currentRun(
  observation: ObservationWindow | undefined,
  runs: TraceRun[]
): TraceRun | undefined {
  const latest = runs.at(-1)
  if (!observation || !latest) {
    return latest
  }
  if (latest.startedAt >= observation.startedAt) {
    return latest
  }
  return undefined
}

function runStatus(
  observation: StageRecord[],
  run: TraceRun | undefined
): AutomationStatus {
  if (run?.cancelled) {
    return { kind: 'stopped' }
  }
  const records = [...observation, ...(run?.attempts.at(-1)?.stages ?? [])]
  if (records.length === 0) {
    return { kind: 'watching' }
  }
  if (records.some((r) => r.stage === 'mount' && r.status === 'ok')) {
    return { kind: 'showing' }
  }
  const pick = records.find((r) => r.reason === 'needsSelection')
  if (pick && pick.status === 'waiting') {
    return { kind: 'needsPick', record: pick }
  }
  const failed = records.find((r) => r.status === 'failed')
  if (failed) {
    return { kind: 'failed', record: failed }
  }
  return { kind: 'running' }
}

/** What automation is doing on this page: the first thing that stops it, else how the run went. */
export function automationStatus(state: AutomationState): AutomationStatus {
  if (state.mode === 'manual') {
    return { kind: 'off' }
  }
  if (state.mode === 'xpath' && !state.hasIntegration) {
    return { kind: 'notSetUp' }
  }
  if (state.mode === 'ai' && state.isPermissive) {
    return { kind: 'tooBroad' }
  }
  if (state.isPaused) {
    return { kind: 'paused' }
  }
  if (!state.hasVideo) {
    return { kind: 'noVideo' }
  }
  return runStatus(state.observation, state.run)
}
