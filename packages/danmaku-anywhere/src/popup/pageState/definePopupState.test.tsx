import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { z } from 'zod'
import { definePopupState } from './definePopupState'
import { getPageState, replacePageState } from './pageStateStore'

const useSearchState = definePopupState('search', {
  keyword: z.string().catch(''),
  providerId: z.string().optional().catch(undefined),
})

type SearchState = ReturnType<typeof useSearchState>

const roots: Root[] = []

function renderSearchState(): { current: SearchState } {
  const result = {} as { current: SearchState }
  function Probe() {
    result.current = useSearchState()
    return null
  }
  const root = createRoot(document.createElement('div'))
  roots.push(root)
  act(() => {
    root.render(<Probe />)
  })
  return result
}

describe('definePopupState', () => {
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

  it('starts from the defaults when nothing was restored', () => {
    expect(renderSearchState().current[0]).toEqual({
      keyword: '',
      providerId: undefined,
    })
  })

  it('starts from the restored state', () => {
    replacePageState({ search: { keyword: 'harbor', providerId: 'example' } })
    expect(renderSearchState().current[0]).toEqual({
      keyword: 'harbor',
      providerId: 'example',
    })
  })

  it('resets only the restored fields that no longer fit', () => {
    replacePageState({ search: { keyword: 42, providerId: 'example' } })
    expect(renderSearchState().current[0]).toEqual({
      keyword: '',
      providerId: 'example',
    })
  })

  it('starts from the defaults when the restored state is not an object', () => {
    replacePageState({ search: 'harbor' })
    expect(renderSearchState().current[0]).toEqual({
      keyword: '',
      providerId: undefined,
    })
  })

  it('updates only the fields it is given and shares them with other readers', () => {
    replacePageState({ search: { keyword: 'harbor', providerId: 'example' } })
    const first = renderSearchState()
    const second = renderSearchState()

    act(() => {
      first.current[1]({ keyword: 'frieren' })
    })

    expect(second.current[0]).toEqual({
      keyword: 'frieren',
      providerId: 'example',
    })
    expect(getPageState()).toEqual({
      search: { keyword: 'frieren', providerId: 'example' },
    })
  })
})
