import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { VideoEventService } from '@/content/player/videoEvent/VideoEventService'
import { VideoNodeObserverService } from '@/content/player/videoObserver/VideoNodeObserverService'
import { installFakePlatform } from '@/tests/platform/createFakePlatform'
import { SegmentVideoReporter } from './SegmentVideoReporter'

function makeVideo() {
  const video = document.createElement('video')
  Object.defineProperty(video, 'duration', { value: 180 })
  video.checkVisibility = () => true
  document.body.append(video)
  return video
}

function playTo(video: HTMLVideoElement, seconds: number) {
  video.currentTime = seconds
  video.dispatchEvent(new Event('timeupdate'))
}

describe('SegmentVideoReporter', () => {
  let observer: VideoNodeObserverService
  let reporter: SegmentVideoReporter
  let video: HTMLVideoElement
  let reports: string[]

  const handlers = {
    loaded: (sec: number) => reports.push(`loaded ${sec}`),
    finished: (sec: number | null) => reports.push(`finished ${sec}`),
  }

  beforeEach(async () => {
    installFakePlatform({ dom: { openOrClosedShadowRoot: () => null } })
    vi.useFakeTimers()
    reports = []
    video = makeVideo()
    observer = new VideoNodeObserverService()
    reporter = new SegmentVideoReporter(
      new VideoEventService(observer),
      observer
    )
    observer.start('video')
    reporter.start(handlers)
    await Promise.resolve()
    reports = []
  })

  afterEach(() => {
    observer.stop()
    video.remove()
    vi.useRealTimers()
  })

  it('reports an end once, and takes it back on a rewind', () => {
    playTo(video, 100)
    playTo(video, 179.5)
    playTo(video, 180)
    expect(reports).toEqual(['finished 180'])

    video.currentTime = 20
    video.dispatchEvent(new Event('seeking'))
    expect(reports).toEqual(['finished 180', 'finished null'])
  })

  it('says nothing while stopped, and reports each event once afterwards', () => {
    reporter.stop()
    video.dispatchEvent(new Event('loadedmetadata'))
    playTo(video, 179.5)
    expect(reports).toEqual([])

    reporter.start(handlers)
    playTo(video, 180)
    expect(reports).toEqual(['finished 180'])
  })
})
