import { beforeEach, describe, expect, it } from 'vitest'
import {
  createSegmentTrack,
  finishVideo,
  followEpisodes,
  loadVideo,
  moveStart,
  type SegmentTrack,
  stepOverlap,
} from './segmentTrack'

const EPISODE_SEC = 1440

function episode(id: number) {
  return {
    id,
    comments: [
      { p: `${EPISODE_SEC},1,16777215`, m: 'last' },
      { p: '1,1,16777215', m: 'first' },
    ],
  } as never
}

describe('segment track', () => {
  let track: SegmentTrack

  function finish(durationSec: number | null) {
    track = finishVideo(track, durationSec)
  }

  function load(durationSec: number) {
    track = loadVideo(track, durationSec)
  }

  function mount(id: number) {
    track = followEpisodes(track, [episode(id)])
  }

  beforeEach(() => {
    track = createSegmentTrack()
    mount(1)
    load(180)
  })

  it('adds up the videos that played to their end', () => {
    finish(180)
    load(200)
    mount(1)
    finish(200)
    load(190)

    expect(track.startSec).toBe(380)
  })

  it('counts a finished video once when the next one is reported twice', () => {
    finish(180)
    load(200)
    load(200)

    expect(track.startSec).toBe(180)
  })

  it('stays put when the viewer seeks away from the end and changes source', () => {
    finish(180)
    finish(null)
    load(200)

    expect(track.startSec).toBe(0)
  })

  it('starts over for another episode, even one mounted after its video loaded', () => {
    finish(180)
    load(200)
    mount(2)

    expect(track.startSec).toBe(0)
  })

  it('does not continue from a video that held the whole episode', () => {
    finish(1420)
    load(200)

    expect(track.startSec).toBe(0)
  })

  it('starts over when the next video holds the whole episode', () => {
    finish(180)
    load(200)
    load(1420)

    expect(track.startSec).toBe(0)
  })

  it('leaves out a short ad between segments', () => {
    finish(180)
    load(30)
    finish(30)
    load(200)

    expect(track.startSec).toBe(180)
  })

  describe('when each video repeats the end of the one before', () => {
    function overlap(sec: number) {
      track = stepOverlap(track, sec)
    }

    it('takes the overlap off every video that follows', () => {
      overlap(5)
      expect(track.startSec).toBe(0)

      finish(170)
      load(175)
      finish(175)
      load(175)

      expect(track.startSec).toBe(335)
    })

    it('corrects the videos already carried over', () => {
      finish(170)
      load(175)
      finish(175)
      load(175)
      overlap(5)
      expect(track.startSec).toBe(335)

      overlap(-5)
      expect(track.startSec).toBe(345)
    })

    it('leaves a start that was set by hand, then counts from there', () => {
      finish(170)
      load(175)
      track = moveStart(track, 300)
      overlap(5)
      expect(track.startSec).toBe(300)

      finish(175)
      load(175)
      overlap(1)
      expect(track.startSec).toBe(469)
    })

    it('stays between none and half a minute', () => {
      finish(180)
      load(180)
      overlap(-1)
      expect(track).toMatchObject({ overlapSec: 0, startSec: 180 })

      overlap(100)
      expect(track).toMatchObject({ overlapSec: 30, startSec: 150 })
    })

    it('is kept for the next episode', () => {
      overlap(5)
      finish(180)
      load(180)
      mount(2)
      expect(track.startSec).toBe(0)

      finish(180)
      load(180)
      expect(track.startSec).toBe(175)
    })
  })
})
