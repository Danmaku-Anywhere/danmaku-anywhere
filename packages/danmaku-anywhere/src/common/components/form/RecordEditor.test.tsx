import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { RecordEditor } from './RecordEditor'

let root: Root
let container: HTMLElement
let changes: Record<string, string>[]

beforeEach(() => {
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  changes = []
})

afterEach(() => {
  act(() => {
    root.unmount()
  })
  container.remove()
})

async function renderEditor(
  value: Record<string, string>,
  valueType: 'string' | 'json'
) {
  await act(async () => {
    root.render(
      <RecordEditor
        value={value}
        valueType={valueType}
        onChange={(record) => changes.push(record)}
      />
    )
  })
}

async function typeInto(selector: string, text: string) {
  const field = container.querySelector<HTMLInputElement | HTMLTextAreaElement>(
    selector
  )
  if (!field) {
    throw new Error(`no field matches ${selector}`)
  }
  await act(async () => {
    // React ignores a value set through its own patched setter.
    const prototype = Object.getPrototypeOf(field)
    Object.getOwnPropertyDescriptor(prototype, 'value')?.set?.call(field, text)
    field.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

async function clickButton(index: number) {
  await act(async () => {
    container.querySelectorAll('button')[index].click()
  })
}

const VALUE = 'textarea[name="entries.0.value"]'

describe('RecordEditor', () => {
  it('reports nothing until something is edited', async () => {
    await renderEditor({ vendor: '{"a":1}' }, 'json')

    expect(changes).toEqual([])
  })

  it.each(['{"a":', ''])(
    'passes on and flags the JSON value %j',
    async (text) => {
      await renderEditor({ vendor: '{"a":1}' }, 'json')
      await typeInto(VALUE, text)

      expect(changes.at(-1)).toEqual({ vendor: text })
      expect(container.textContent).toContain('Invalid JSON')
    }
  )

  it('reports an edit that is typed back to the original', async () => {
    await renderEditor({ vendor: '{"a":1}' }, 'json')
    await typeInto(VALUE, '{"a":')
    await typeInto(VALUE, '{"a":1}')

    expect(changes.at(-1)).toEqual({ vendor: '{"a":1}' })
  })

  it('flags the blank value of a new JSON row once it has a key', async () => {
    await renderEditor({}, 'json')
    await clickButton(0)
    expect(container.textContent).not.toContain('Invalid JSON')

    await typeInto('input[name="entries.0.key"]', 'vendor')
    expect(changes.at(-1)).toEqual({ vendor: '' })
    expect(container.textContent).toContain('Invalid JSON')

    await typeInto(VALUE, '{"a":1}')
    expect(container.textContent).not.toContain('Invalid JSON')
  })

  it('reports a new row that is removed again', async () => {
    await renderEditor({}, 'string')
    await clickButton(0)
    await typeInto('input[name="entries.0.key"]', 'x-test')
    expect(changes.at(-1)).toEqual({ 'x-test': '' })

    await clickButton(0)
    expect(changes.at(-1)).toEqual({})
  })
})
