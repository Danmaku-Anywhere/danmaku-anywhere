import { mountMockSite, NAVIGATE_EVENT } from '@danmaku-anywhere/mock-site'
import { selectors } from '@danmaku-anywhere/mock-site/selectors'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * The mounted watch page keeps the contract the seeded integration depends
 * on: the title, season and episode XPaths each find one node, those nodes
 * stay mounted and only change their text between episodes, and the video
 * gets a new address for every episode.
 */

function nodesAt(xpath: string) {
  const result = document.evaluate(
    xpath,
    document,
    null,
    XPathResult.ORDERED_NODE_SNAPSHOT_TYPE
  )
  return Array.from({ length: result.snapshotLength }, (_, i) =>
    result.snapshotItem(i)
  )
}

function readPage() {
  const nodes = [selectors.title, selectors.season, selectors.episode].flatMap(
    nodesAt
  )
  return {
    nodes,
    texts: nodes.map((node) => node?.textContent),
    src: document.querySelector<HTMLVideoElement>(selectors.video)?.src,
  }
}

async function open(path: string) {
  await act(async () => {
    history.pushState(null, '', path)
    window.dispatchEvent(new Event(NAVIGATE_EVENT))
  })
}

describe('watch page', () => {
  beforeEach(async () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    vi.stubGlobal('fetch', async () => new Response('clip'))
    URL.createObjectURL = () => 'blob:clip'
    history.replaceState(null, '', '/watch/freelancer/1/1?lang=en&theme=dark')
    const container = document.createElement('div')
    document.body.replaceChildren(container)
    await act(async () => mountMockSite(container))
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('keeps the integration nodes mounted and gives each episode its own video address', async () => {
    const first = readPage()
    await open('/watch/freelancer/2/3?lang=en&theme=dark')
    const second = readPage()

    expect(first.texts).toEqual(['Freelancer Beyond Deadline', '1', '1'])
    expect(second.texts).toEqual(['Freelancer Beyond Deadline', '2', '3'])
    second.nodes.forEach((node, i) => expect(node).toBe(first.nodes[i]))
    expect(first.src).toMatch(/#freelancer-1-1$/)
    expect(second.src).toMatch(/#freelancer-2-3$/)
  })

  it('announces the rewritten address when the language changes', async () => {
    const seen: string[] = []
    const record = () => seen.push(location.search)
    window.addEventListener(NAVIGATE_EVENT, record)
    const button = [...document.querySelectorAll('button')].find(
      ({ textContent }) => textContent === '中文'
    )
    await act(async () => button?.click())
    window.removeEventListener(NAVIGATE_EVENT, record)

    expect(seen).toEqual(['?lang=zh&theme=dark'])
    expect(readPage().texts).toEqual(['葬送的甲方', '1', '1'])
  })

  it('opens a series on its first season after another show was on season 2', async () => {
    await open('/series/freelancer')
    const tabs = () => [...document.querySelectorAll('[role="tab"]')]
    await act(async () => {
      const second = tabs()[1]
      if (second instanceof HTMLElement) {
        second.click()
      }
    })
    const selected = () =>
      tabs().map((tab) => tab.getAttribute('aria-selected'))
    expect(selected()).toEqual(['false', 'true'])

    await open('/series/oregairu-bug')

    expect(selected()).toEqual(['true', 'false'])
  })
})
