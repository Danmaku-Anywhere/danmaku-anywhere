import { describe, expect, it } from 'vitest'
import { stripWindow } from '@/content/player/densityPlot/stripWindow'

describe('stripWindow', () => {
  it('centres the span on the current time', () => {
    expect(stripWindow(300, 1440, 60)).toEqual({ start: 270, end: 330 })
  })

  it('stays inside the start of the video', () => {
    expect(stripWindow(10, 1440, 60)).toEqual({ start: 0, end: 60 })
  })

  it('stays inside the end of the video', () => {
    expect(stripWindow(1435, 1440, 60)).toEqual({ start: 1380, end: 1440 })
  })

  it('shows the whole of a video shorter than the span', () => {
    expect(stripWindow(2, 5, 60)).toEqual({ start: 0, end: 5 })
  })

  it('is empty before the duration is known', () => {
    expect(stripWindow(0, Number.NaN, 60)).toEqual({ start: 0, end: 0 })
  })
})
