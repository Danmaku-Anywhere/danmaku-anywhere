import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useEdgePlace } from './useEdgePlace'

/**
 * Where the edge button sits is remembered per site. Renders the hook and
 * asserts the place it starts from for good, missing and damaged stored
 * values, and what a move stores.
 */

const KEY = '__da_x:fabEdge'
const DEFAULT_PLACE = { side: 'left', y: 0.8 }

let root: Root | undefined

function renderPlace() {
  const seen: { current: ReturnType<typeof useEdgePlace> | null } = {
    current: null,
  }
  function Probe() {
    seen.current = useEdgePlace()
    return null
  }
  root = createRoot(document.createElement('div'))
  act(() => {
    root?.render(<Probe />)
  })
  return () => {
    if (!seen.current) {
      throw new Error('the hook did not render')
    }
    return seen.current
  }
}

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  localStorage.clear()
})

afterEach(() => {
  act(() => {
    root?.unmount()
  })
  root = undefined
  vi.unstubAllGlobals()
})

describe('useEdgePlace', () => {
  it('starts low on the left and stores nothing until a move', () => {
    const place = renderPlace()

    expect(place().place).toEqual(DEFAULT_PLACE)
    expect(localStorage.getItem(KEY)).toBeNull()
  })

  it('starts from the stored place', () => {
    localStorage.setItem(KEY, JSON.stringify({ side: 'right', y: 0.25 }))

    expect(renderPlace()().place).toEqual({ side: 'right', y: 0.25 })
  })

  it.each([
    ['not JSON', '{'],
    ['null', 'null'],
    ['an unknown side', '{"side":"top","y":0.5}'],
    ['a missing y', '{"side":"right"}'],
    ['a y that is not a number', '{"side":"right","y":"0.5"}'],
    ['a y below 0', '{"side":"right","y":-0.1}'],
    ['a y above 1', '{"side":"right","y":300}'],
  ])('falls back to the default for %s', (_, stored) => {
    localStorage.setItem(KEY, stored)

    expect(renderPlace()().place).toEqual(DEFAULT_PLACE)
  })

  it.each([
    [0.4, 0.4],
    [-0.2, 0],
    [1.3, 1],
  ])('stores a move to %d as %d', (y, stored) => {
    const place = renderPlace()
    act(() => place().movePlace('right', y))

    expect(place().place).toEqual({ side: 'right', y: stored })
    expect(JSON.parse(localStorage.getItem(KEY) ?? '')).toEqual({
      side: 'right',
      y: stored,
    })
  })
})
