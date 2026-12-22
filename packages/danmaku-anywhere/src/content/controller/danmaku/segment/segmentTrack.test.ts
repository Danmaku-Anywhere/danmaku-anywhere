import { beforeEach, describe, expect, it } from 'vitest'
import {
  createSegmentTrack,
  finishVideo,
  followEpisodes,
  loadVideo,
  type SegmentTrack,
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
})
