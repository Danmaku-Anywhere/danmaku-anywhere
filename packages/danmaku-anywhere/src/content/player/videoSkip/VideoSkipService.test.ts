import type { CommentEntity } from '@danmaku-anywhere/danmaku-model'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { i18n } from '@/common/localization/i18n'
import { DanmakuLayoutService } from '@/content/player/danmakuLayout/DanmakuLayoutService'
import { EpisodeClock } from '@/content/player/segment/EpisodeClock'
import { VideoEventService } from '@/content/player/videoEvent/VideoEventService'
import { VideoNodeObserverService } from '@/content/player/videoObserver/VideoNodeObserverService'
import { installFakePlatform } from '@/tests/platform/createFakePlatform'
import { silentLogger } from '@/tests/silentLogger'
import { VideoSkipService } from './VideoSkipService'

vi.unmock('@/common/localization/i18n')

const TWO_TARGETS: CommentEntity[] = [
  { p: '30,1,16777215', m: '空降1:00' },
  { p: '61,1,16777215', m: '空降2:00' },
]

describe('VideoSkipService', () => {
  let observer: VideoNodeObserverService
  let clock: EpisodeClock
  let layout: DanmakuLayoutService
  let service: VideoSkipService
  let video: HTMLVideoElement

  beforeEach(async () => {
    installFakePlatform({ dom: { openOrClosedShadowRoot: () => null } })
    vi.useFakeTimers()
    await i18n.changeLanguage('en')
    video = document.createElement('video')
    video.checkVisibility = () => true
    document.body.append(video)
    observer = new VideoNodeObserverService()
    clock = new EpisodeClock()
    layout = new DanmakuLayoutService()
    service = new VideoSkipService(
      new VideoEventService(observer),
      layout,
      clock,
      silentLogger
    )
    observer.start('video')
    service.enable()
    service.setComments(TWO_TARGETS)
  })

  afterEach(() => {
    act(() => {
      service.disable()
    })
    observer.stop()
    video.remove()
    vi.useRealTimers()
  })

  function playTo(seconds: number) {
    vi.advanceTimersByTime(2000)
    act(() => {
      video.currentTime = seconds
      video.dispatchEvent(new Event('timeupdate'))
    })
  }

  function labels() {
    return Array.from(
      layout.uiLayer.querySelectorAll('.da-text-button'),
      (button) => button.textContent
    )
  }

  it('keeps the second button until its own range ends', () => {
    playTo(58)
    expect(labels()).toEqual(['Skip to 01:00'])

    playTo(62)
    expect(labels()).toEqual(['Skip to 02:00'])
    playTo(64)
    playTo(110)
    expect(labels()).toEqual(['Skip to 02:00'])

    playTo(121)
    expect(labels()).toEqual([])
  })

  it('replaces the button when the comments are set again', () => {
    playTo(40)
    act(() => {
      service.setComments(TWO_TARGETS)
    })
    playTo(42)

    expect(labels()).toEqual(['Skip to 01:00'])
  })

  it('shows the new time when the offset changes', () => {
    playTo(40)
    act(() => {
      clock.setOffset(5_000)
    })

    expect(labels()).toEqual(['Skip to 01:05'])
  })

  it('hides the button while the offset puts the video outside its range', () => {
    playTo(40)
    act(() => {
      clock.setOffset(-70_000)
    })
    expect(labels()).toEqual([])

    act(() => {
      clock.setOffset(5_000)
    })
    playTo(41)
    expect(labels()).toEqual(['Skip to 01:05'])
  })

  it('removes the button of the previous comments', () => {
    playTo(40)
    act(() => {
      service.setComments([])
    })

    expect(labels()).toEqual([])
  })
})
