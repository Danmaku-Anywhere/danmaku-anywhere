import type { Route } from '@playwright/test'
import { loadJsonFixture } from '../setup/fixturesLoader'
import type { NetworkMock } from '../setup/profile'

// The synthetic `example` manifest (e2e/fixtures/manifests/example.json) reads
// everything from this API.
const EXAMPLE_API = /^https:\/\/videos\.example\.com\/api\//

export const EXAMPLE_SEARCH_URL = /^https:\/\/videos\.example\.com\/api\/search/
export const EXAMPLE_SHOW_URL =
  /^https:\/\/videos\.example\.com\/api\/shows\/[^/]+$/
export const EXAMPLE_SESSION_URL =
  /^https:\/\/videos\.example\.com\/api\/session$/

export const EXAMPLE_EPISODE_URL =
  'https://videos.example.com/watch/show-1/ep-1'

export interface ExampleSourceFixtures {
  search: unknown
  show: unknown
  episodes: unknown
  danmakuIndex: unknown
  // Keyed by the segment names the danmaku index lists.
  danmakuSegments: Record<string, unknown>
  session: unknown
}

export function exampleSourceFixtures(
  overrides: Partial<ExampleSourceFixtures> = {}
): ExampleSourceFixtures {
  return {
    search: loadJsonFixture('example/search.json'),
    show: loadJsonFixture('example/show.json'),
    episodes: loadJsonFixture('example/episodes.json'),
    danmakuIndex: loadJsonFixture('example/danmaku-index.json'),
    danmakuSegments: {
      '0': loadJsonFixture('example/danmaku-segment-0.json'),
      '30000': loadJsonFixture('example/danmaku-segment-30000.json'),
    },
    session: { loggedIn: true },
    ...overrides,
  }
}

function respondTo(path: string[], fixtures: ExampleSourceFixtures): unknown {
  const [resource, id, child] = path
  if (resource === 'search') {
    return fixtures.search
  }
  if (resource === 'session') {
    return fixtures.session
  }
  if (resource === 'shows') {
    return child === 'episodes' ? fixtures.episodes : fixtures.show
  }
  if (resource === 'danmaku' && id !== undefined) {
    if (child === undefined) {
      return fixtures.danmakuIndex
    }
    return fixtures.danmakuSegments[child]
  }
  return undefined
}

export function mockExampleSource(
  fixtures: ExampleSourceFixtures = exampleSourceFixtures()
): NetworkMock {
  return {
    pattern: EXAMPLE_API,
    respond: async (route: Route) => {
      const { pathname } = new URL(route.request().url())
      const path = pathname.replace(/^\/api\//, '').split('/')
      const body = respondTo(path, fixtures)
      if (body === undefined) {
        await route.fulfill({ status: 404, body: `no fixture: ${pathname}` })
        return
      }
      await route.fulfill({ json: body })
    },
  }
}
