export const BACKGROUND_READY_EVENT = 'backgroundReady'

interface WorkerSession {
  sessionId: string
  tabUrl: string
}

export function workerName(session: WorkerSession): string {
  return JSON.stringify(session)
}

export function parseWorkerName(name: string): WorkerSession {
  return JSON.parse(name) as WorkerSession
}
