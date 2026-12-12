import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { z } from 'zod'
import { getPageState, replacePageState } from './pageStateStore'
import { usePopupState } from './usePopupState'

const filterSchema = z.string()

type Filter = ReturnType<typeof usePopupState<string>>

const roots: Root[] = []

function renderFilter(): { current: Filter } {
  const result = {} as { current: Filter }
  function Probe() {
    result.current = usePopupState('mount.filter', filterSchema, '')
    return null
  }
  const root = createRoot(document.createElement('div'))
  roots.push(root)
  act(() => {
    root.render(<Probe />)
  })
  return result
}

describe('usePopupState', () => {
  beforeEach(() => {
    Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', true)
    replacePageState({})
  })

  afterEach(() => {
    for (const root of roots.splice(0)) {
      act(() => {
        root.unmount()
      })
    }
  })

  it('starts from the initial value when nothing was restored', () => {
    expect(renderFilter().current[0]).toBe('')
  })

  it('starts from the restored value', () => {
    replacePageState({ 'mount.filter': 'harbor' })
    expect(renderFilter().current[0]).toBe('harbor')
  })

  it('falls back to the initial value when the restored value does not match the schema', () => {
    replacePageState({ 'mount.filter': 42, 'search.keyword': 'harbor' })
    expect(renderFilter().current[0]).toBe('')
    expect(getPageState()).toMatchObject({ 'search.keyword': 'harbor' })
  })

  it('saves what the page sets and shares it with other readers of the key', () => {
    const first = renderFilter()
    const second = renderFilter()

    act(() => {
      first.current[1]('frieren')
    })

    expect(second.current[0]).toBe('frieren')
    expect(getPageState()).toEqual({ 'mount.filter': 'frieren' })
  })
})
