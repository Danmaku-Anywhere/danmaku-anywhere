import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AiIntegrationObserver } from './AiIntegrationObserver'

/**
 * The AI observer waits for the page to settle, then reports the page's meta
 * and heading HTML for a parser to read. A run that a reset abandons before
 * the wait ends reports nothing but the cleared media. Records emitted events.
 */

function record(observer: AiIntegrationObserver) {
  const events: string[] = []
  observer.on({
    rawMediaChange: (raw) => {
      events.push(raw.kind === 'pageMeta' ? `pageMeta ${raw.html}` : raw.kind)
    },
    mediaCleared: () => {
      events.push('mediaCleared')
    },
  })
  return events
}

describe('AiIntegrationObserver', () => {
  let observer: AiIntegrationObserver

  beforeEach(() => {
    vi.useFakeTimers()
    document.head.innerHTML = '<title>Show A</title>'
    observer = new AiIntegrationObserver()
  })

  afterEach(() => {
    observer.destroy()
    document.head.innerHTML = ''
    vi.useRealTimers()
  })

  it('reports the page once it has had time to load', async () => {
    const events = record(observer)

    observer.run()
    await vi.advanceTimersByTimeAsync(1999)
    expect(events).toEqual([])

    await vi.advanceTimersByTimeAsync(1)
    expect(events).toEqual(['pageMeta <title>Show A</title>'])
  })

  it('reports nothing for a run reset before the page settled', async () => {
    const events = record(observer)

    observer.run()
    await vi.advanceTimersByTimeAsync(1000)
    observer.reset()
    await vi.advanceTimersByTimeAsync(2000)

    expect(events).toEqual(['mediaCleared'])
  })
})
