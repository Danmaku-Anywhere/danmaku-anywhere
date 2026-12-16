import { describe, expect, it } from 'vitest'
import { DirectFrameStrategy } from './DirectFrameStrategy'
import { asVideo, makeVideo } from './fakeVideo'

describe('DirectFrameStrategy', () => {
  it('reads the live element at its current media time', async () => {
    const video = makeVideo({ readyState: 2, currentTime: 7.5 })
    const strategy = new DirectFrameStrategy(asVideo(video))

    expect(await strategy.acquire()).toEqual({
      status: 'frame',
      frame: { element: asVideo(video), mediaTime: 7.5 },
    })
  })

  it('reports pending while no frame is decoded', async () => {
    const strategy = new DirectFrameStrategy(asVideo(makeVideo()))

    expect(await strategy.acquire()).toEqual({ status: 'pending' })
  })
})
