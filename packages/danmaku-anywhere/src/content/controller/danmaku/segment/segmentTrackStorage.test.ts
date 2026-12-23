import { afterEach, describe, expect, it, vi } from 'vitest'
import { createSegmentTrack } from './segmentTrack'
import { readSegmentTrack, writeSegmentTrack } from './segmentTrackStorage'

const TRACK = { ...createSegmentTrack(), startSec: 540, finishedSec: 180 }

function arriveBy(type: 'navigate' | 'reload') {
  vi.spyOn(performance, 'getEntriesByType').mockReturnValue([
    Object.assign({ type }) as PerformanceEntry,
  ])
}

describe('stored segment track', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    sessionStorage.clear()
  })

  it('carries a finished video over to the next page', () => {
    arriveBy('navigate')
    writeSegmentTrack(TRACK)
    expect(readSegmentTrack()).toEqual(TRACK)
  })

  it('does not count the finished video when the page is reloaded', () => {
    arriveBy('reload')
    writeSegmentTrack(TRACK)
    expect(readSegmentTrack()).toEqual({ ...TRACK, finishedSec: null })
  })

  it('is off once cleared, or when the page wrote something else there', () => {
    arriveBy('navigate')
    writeSegmentTrack(TRACK)
    const [key] = Object.keys(sessionStorage)
    writeSegmentTrack(null)
    expect(readSegmentTrack()).toBeNull()
    sessionStorage.setItem(key, '{"startSec":"9"}')
    expect(readSegmentTrack()).toBeNull()
  })

  it('is off on a page that forbids storage', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('denied', 'SecurityError')
    })
    expect(readSegmentTrack()).toBeNull()
  })
})
