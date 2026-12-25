import {
  type Bookmark,
  DanmakuSourceType,
  type EpisodeLite,
  type Season,
  type WithSeason,
} from '@danmaku-anywhere/danmaku-model'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, createRef } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { makeEpisode, makeSeason } from '@/tests/factories'
import { DanmakuTree, type DanmakuTreeApi } from './DanmakuTree'

/**
 * What a multi-select in the library tree hands to the delete action. Ticking
 * episodes selects only those episodes, even when they are the only ones the
 * tree shows for their season; the season is selected only by its own
 * checkbox, and unticking any of its episodes lets go of it again.
 */

const library = vi.hoisted(() => ({
  episodes: [] as WithSeason<EpisodeLite>[],
  seasons: [] as Season[],
  bookmarks: [] as Bookmark[],
}))

vi.mock('@/common/danmaku/queries/useEpisodes', () => ({
  useEpisodesLiteSuspense: () => ({ data: library.episodes }),
}))

vi.mock('@/common/danmaku/queries/useCustomEpisodes', () => ({
  useCustomEpisodeLiteSuspense: () => ({ data: [] }),
}))

vi.mock('@/common/anime/queries/useGetAllSeasonsSuspense', () => ({
  useGetAllSeasonsSuspense: () => ({ data: library.seasons }),
}))

vi.mock('@/common/bookmark/queries/useBookmarks', () => ({
  useBookmarksSuspense: () => ({ data: library.bookmarks }),
}))

vi.mock('@/common/bookmark/queries/useBookmarkRefresh', () => ({
  useBookmarkRefresh: () => ({ mutate: vi.fn() }),
}))

vi.mock('@/common/options/providerConfig/useProviderConfig', () => ({
  useProviderConfig: () => ({
    getProviderById: () => undefined,
    configs: [
      {
        id: 'dandanplay',
        manifestId: 'dandanplay',
        name: 'DanDanPlay',
        enabled: true,
        configValues: {},
      },
    ],
  }),
}))

vi.mock('@/common/options/localMatchingRule/useLocalMatchingRule', () => ({
  useNamingRules: () => ({ rules: [] }),
}))

vi.mock('./usePersistedExpandedItems', () => ({
  usePersistedExpandedItems: () => ({
    expandedItems: ['season-1'],
    handleExpandedItemsChange: vi.fn(),
  }),
}))

const season = makeSeason({ id: 1, title: 'Show' })

function makeEpisodeLite(id: number, title: string): WithSeason<EpisodeLite> {
  const { comments: _, ...lite } = makeEpisode({
    id,
    title,
    indexedId: `ep-${id}`,
  })
  return { ...lite, season }
}

let root: Root
let container: HTMLElement
const tree = createRef<DanmakuTreeApi>()

function render(filter = '') {
  act(() => {
    root.render(
      <QueryClientProvider client={new QueryClient()}>
        <DanmakuTree
          ref={tree}
          filter={filter}
          typeFilter={[DanmakuSourceType.DanDanPlay]}
          onSelect={vi.fn()}
          onViewDanmaku={vi.fn()}
          onImport={vi.fn()}
          onGoSearch={vi.fn()}
          onClearFilter={vi.fn()}
          multiselect
        />
      </QueryClientProvider>
    )
  })
}

function toggle(itemId: string) {
  const checkbox = container.querySelector<HTMLInputElement>(
    `[data-testid="tree-item-${itemId}"] input[type="checkbox"]`
  )
  if (!checkbox) {
    throw new Error(`No checkbox for ${itemId}`)
  }
  act(() => {
    checkbox.click()
  })
}

function selection() {
  const selected = tree.current?.getSelectedEpisodes()
  return {
    seasons: selected?.seasons.map((s) => s.id),
    episodes: selected?.episodes.map((ep) => ep.id).sort(),
  }
}

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  library.seasons = [season]
  library.episodes = [
    makeEpisodeLite(1, 'Alpha'),
    makeEpisodeLite(2, 'Beta'),
    makeEpisodeLite(3, 'Gamma'),
  ]
  library.bookmarks = []
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => {
    root.unmount()
  })
  container.remove()
})

describe('DanmakuTree multi-select', () => {
  it('leaves the season out when the only episode a filter shows is ticked', () => {
    render('alpha')
    toggle('episode-1')

    expect(selection()).toEqual({ seasons: [], episodes: [1] })
  })

  it('leaves a followed season out when its only downloaded episode is ticked', () => {
    library.episodes = [makeEpisodeLite(1, 'Alpha')]
    library.bookmarks = [
      {
        id: 1,
        seasonId: 1,
        episodes: [1, 2, 3, 4, 5].map((n) => ({
          title: `Episode ${n}`,
          indexedId: `ep-${n}`,
          providerIds: {},
        })),
        lastRefreshed: 0,
        timeUpdated: 0,
        version: 1,
      },
    ]
    render()
    toggle('episode-1')

    expect(selection()).toEqual({ seasons: [], episodes: [1] })
  })

  it('selects the season when its own checkbox is ticked', () => {
    render()
    toggle('season-1')

    expect(selection()).toEqual({ seasons: [1], episodes: [] })
  })

  it('lets go of a ticked season when one of its episodes is unticked', () => {
    render()
    toggle('season-1')
    toggle('episode-2')

    expect(selection()).toEqual({ seasons: [], episodes: [1, 3] })
  })
})
