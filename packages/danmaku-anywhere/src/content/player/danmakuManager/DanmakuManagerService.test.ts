import type { Container } from 'inversify'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createUiContainer } from '@/common/ioc/uiIoc'
import { EpisodeClock } from '@/content/player/segment/EpisodeClock'
import { VideoNodeObserverService } from '@/content/player/videoObserver/VideoNodeObserverService'
import { installFakePlatform } from '@/tests/platform/createFakePlatform'
import { DanmakuManagerService } from './DanmakuManagerService'

describe('DanmakuManagerService', () => {
  let container: Container
  let manager: DanmakuManagerService
  let video: HTMLVideoElement

  beforeEach(async () => {
    installFakePlatform({ dom: { openOrClosedShadowRoot: () => null } })
    video = document.createElement('video')
    video.checkVisibility = () => true
    document.body.append(video)
    container = createUiContainer()
    manager = container.get(DanmakuManagerService)
    manager.start('video')
    await expect.poll(() => manager.video).toBe(video)
  })

  afterEach(() => {
    container.get(VideoNodeObserverService).stop()
    video.remove()
  })

  it('seeks to where the offset puts the comment', () => {
    manager.setOffset(20_000)
    manager.seek(60)

    expect(video.currentTime).toBe(80)
  })

  it('stays put for a comment from an earlier segment', () => {
    video.currentTime = 30
    container.get(EpisodeClock).setSegment({ startSec: 600, overlapSec: 0 })

    manager.seek(590)
    expect(video.currentTime).toBe(30)

    manager.seek(660)
    expect(video.currentTime).toBe(60)
  })
})
