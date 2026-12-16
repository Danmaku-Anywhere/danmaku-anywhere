import { describe, expect, it } from 'vitest'
import { StripView } from '@/content/player/densityPlot/StripView'

function opened(duration = 120, currentTime = 60) {
  const view = new StripView()
  view.open(duration, currentTime, false)
  return view
}

describe('StripView', () => {
  it('shows the 20 seconds around the playhead, kept inside the video', () => {
    expect(opened().window()).toEqual({ start: 50, span: 20 })
    expect(opened(120, 3).window()).toEqual({ start: 0, span: 20 })
    expect(opened(120, 118).window()).toEqual({ start: 100, span: 20 })
    expect(opened(8, 4).window()).toEqual({ start: 1.5, span: 5 })
  })

  it('keeps a pinned moment at the same place across a zoom', () => {
    const view = opened()
    view.zoomAround(65, 0.75, 10)
    expect(view.window()).toEqual({ start: 57.5, span: 10 })
  })

  it('lets a zoom leave the playhead off screen until playback follows it', () => {
    const view = opened()
    view.zoomAround(69, 0.95, 5)
    expect(view.window().start).toBeCloseTo(64.25)
    view.follow(60.1)
    expect(view.window().start).toBeCloseTo(60.1)
  })

  it('brings the playhead back to the middle after a seek', () => {
    const view = opened()
    view.zoomAround(69, 0.95, 5)
    view.seek(60.5)
    expect(view.window().start).toBeCloseTo(64.75)
    view.seek(90)
    expect(view.window()).toEqual({ start: 87.5, span: 5 })
  })

  it('clamps a zoom between 5 seconds and the whole video', () => {
    const view = opened()
    view.zoomAround(60, 0.5, 1)
    expect(view.window().span).toBe(5)
    view.zoomAround(60, 0.5, 1000)
    expect(view.isWhole()).toBe(true)
  })

  it('steps through the presets up to the whole video', () => {
    const view = opened(300)
    const spans = [view.window().span]
    for (const direction of [-1, -1, 1, 1, 1, 1] as const) {
      view.step(direction, false)
      spans.push(view.window().span)
    }
    expect(spans).toEqual([20, 10, 5, 10, 20, 60, 300])
  })

  it('steps from where a running zoom is heading', () => {
    const view = opened()
    view.step(-1, true)
    view.step(-1, true)
    view.advance(Number.POSITIVE_INFINITY)
    expect(view.window().span).toBe(5)
  })

  it('zooms in from the whole video when opened with motion', () => {
    const view = new StripView()
    view.open(120, 60, true)
    expect(view.isWhole()).toBe(true)
    view.advance(Number.POSITIVE_INFINITY)
    expect(view.window()).toEqual({ start: 50, span: 20 })
  })

  it('toggles between 20 seconds and the whole video', () => {
    const view = opened()
    view.toggle(false)
    expect(view.isWhole()).toBe(true)
    view.toggle(false)
    expect(view.window().span).toBe(20)
  })

  it('zooms out to the whole video from a preset just shorter than it', () => {
    for (const duration of [20.4, 60.3, 300.4]) {
      const view = new StripView()
      view.open(duration, 10, false)
      for (let i = 0; i < 5; i++) {
        view.step(1, false)
      }
      expect(view.isWhole()).toBe(true)
    }
  })

  it('opens a short video on the longest preset shorter than it', () => {
    const view = new StripView()
    view.open(12, 6, true)
    expect(view.isWhole()).toBe(true)
    view.advance(Number.POSITIVE_INFINITY)
    expect(view.window().span).toBe(10)
    view.toggle(false)
    expect(view.isWhole()).toBe(true)
  })

  it('does not animate a video too short to zoom', () => {
    const view = new StripView()
    view.open(4, 2, true)
    expect(view.isZooming()).toBe(false)
    expect(view.window()).toEqual({ start: 0, span: 4 })
  })
})
