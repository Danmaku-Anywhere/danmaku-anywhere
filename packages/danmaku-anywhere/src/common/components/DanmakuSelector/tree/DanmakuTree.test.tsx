import {
  type Bookmark,
  type CustomEpisodeLite,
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
 * checkbox, and unticking any of its episodes lets go of it again. Toggling a
 * row whose visible episodes are all ticked clears them first, so excluding a
 * show after "Select all" never picks up its hidden episodes. Unticking a row
 * under a filter also unticks what the filter hides in it.
 */

const library = vi.hoisted(() => ({
  episodes: [] as WithSeason<EpisodeLite>[],
  customEpisodes: [] as CustomEpisodeLite[],
  seasons: [] as Season[],
  bookmarks: [] as Bookmark[],
}))

vi.mock('@/common/danmaku/queries/useEpisodes', () => ({
  useEpisodesLiteSuspense: () => ({ data: library.episodes }),
}))

vi.mock('@/common/danmaku/queries/useCustomEpisodes', () => ({
  useCustomEpisodeLiteSuspense: () => ({ data: library.customEpisodes }),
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
    expandedItems: ['season-1', 'season-2', 'season-custom', 'folder-Show'],
    handleExpandedItemsChange: vi.fn(),
  }),
}))

const season = makeSeason({ id: 1, title: 'Show' })
const otherSeason = makeSeason({
  id: 2,
  title: 'Zeta show',
  indexedId: 'season-2',
})

function makeEpisodeLite(id: number, title: string): WithSeason<EpisodeLite> {
  const { comments: _, ...lite } = makeEpisode({
    id,
    title,
    indexedId: `ep-${id}`,
  })
  return { ...lite, season }
}

function makeCustomEpisodeLite(id: number, title: string): CustomEpisodeLite {
  return {
    id,
    title,
    commentCount: 0,
    schemaVersion: 4,
    version: 1,
    timeUpdated: 0,
  }
}

function makeBookmark(episodeIds: number[]): Bookmark {
  return {
    id: 1,
    seasonId: 1,
    episodes: episodeIds.map((n) => ({
      title: `Episode ${n}`,
      indexedId: `ep-${n}`,
      providerIds: {},
    })),
    lastRefreshed: 0,
    timeUpdated: 0,
    version: 1,
  }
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
          typeFilter={[DanmakuSourceType.DanDanPlay, DanmakuSourceType.MacCMS]}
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

function treeItem(itemId: string): HTMLElement {
  const item = container.querySelector<HTMLElement>(
    `[data-testid="tree-item-${itemId}"]`
  )
  if (!item) {
    throw new Error(`No tree item ${itemId}`)
  }
  return item
}

function toggle(itemId: string, { shiftKey = false } = {}) {
  const checkbox = treeItem(itemId).querySelector('input[type="checkbox"]')
  act(() => {
    checkbox?.dispatchEvent(
      new MouseEvent('click', { bubbles: true, cancelable: true, shiftKey })
    )
  })
}

function selectAll() {
  act(() => {
    tree.current?.selectAll()
  })
}

function selection() {
  const selected = tree.current?.getSelectedEpisodes()
  return {
    seasons: selected?.seasons.map((s) => s.id),
    episodes: selected?.episodes.map((ep) => ep.id).sort(),
    customEpisodes: selected?.customEpisodes.map((ep) => ep.id).sort(),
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
  library.customEpisodes = []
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

    expect(selection()).toMatchObject({ seasons: [], episodes: [1] })
  })

  it('leaves a followed season out when its only downloaded episode is ticked', () => {
    library.episodes = [makeEpisodeLite(1, 'Alpha')]
    library.bookmarks = [makeBookmark([1, 2, 3, 4, 5])]
    render()
    toggle('episode-1')

    expect(selection()).toMatchObject({ seasons: [], episodes: [1] })
  })

  it('selects the season when its own checkbox is ticked', () => {
    render()
    toggle('season-1')

    expect(selection()).toMatchObject({ seasons: [1], episodes: [] })
  })

  it('lets go of a ticked season when one of its episodes is unticked', () => {
    render()
    toggle('season-1')
    toggle('episode-2')

    expect(selection()).toMatchObject({ seasons: [], episodes: [1, 3] })
  })

  it('clears a season whose visible episodes are all ticked, then selects it', () => {
    library.episodes = [
      ...library.episodes,
      { ...makeEpisodeLite(4, 'Alpha'), seasonId: 2, season: otherSeason },
    ]
    library.seasons = [season, otherSeason]
    render('alpha')
    selectAll()

    toggle('season-1')
    expect(selection()).toMatchObject({ seasons: [], episodes: [4] })

    toggle('season-1')
    expect(selection()).toMatchObject({ seasons: [1], episodes: [4] })
  })

  it('unticks the hidden episodes of a ticked season with it', () => {
    render()
    toggle('season-1')
    render('alpha')
    toggle('season-1')
    render()

    expect(selection()).toMatchObject({ seasons: [], episodes: [] })
  })

  it('unticks the hidden episodes of a season after selecting all', () => {
    render()
    selectAll()
    render('alpha')
    toggle('season-1')
    render()

    expect(selection()).toMatchObject({ seasons: [], episodes: [] })
  })

  it('keeps the hidden episodes when only a visible one is unticked', () => {
    render()
    toggle('season-1')
    render('alpha')
    toggle('episode-1')
    render()

    expect(selection()).toMatchObject({ seasons: [], episodes: [2, 3] })
  })

  it('starts a shift range at the season that was just unticked', () => {
    library.episodes = [
      makeEpisodeLite(1, 'Alpha'),
      { ...makeEpisodeLite(4, 'Delta'), seasonId: 2, season: otherSeason },
    ]
    library.seasons = [season, otherSeason]
    render()
    selectAll()
    toggle('episode-4')
    toggle('season-1')
    toggle('season-2', { shiftKey: true })

    expect(selection()).toMatchObject({ seasons: [1, 2], episodes: [] })
  })

  it('selects a season that has only some of its episodes ticked', () => {
    render()
    toggle('episode-1')
    toggle('season-1')

    expect(selection()).toMatchObject({ seasons: [1], episodes: [] })
  })

  it('selects a followed season that has nothing downloaded', () => {
    library.episodes = []
    library.bookmarks = [makeBookmark([1, 2])]
    render()
    toggle('season-1')

    expect(selection()).toMatchObject({ seasons: [1], episodes: [] })
  })

  it('keeps ticked episodes when a shift range reaches their season', () => {
    library.episodes = [
      makeEpisodeLite(1, 'Alpha'),
      { ...makeEpisodeLite(4, 'Delta'), seasonId: 2, season: otherSeason },
    ]
    library.seasons = [season, otherSeason]
    render()
    toggle('episode-4')
    toggle('episode-1')
    toggle('season-2', { shiftKey: true })

    expect(selection()).toMatchObject({ seasons: [2], episodes: [1] })
  })

  it('clears the local folders whose files are all ticked, nested ones included', () => {
    library.episodes = []
    library.customEpisodes = [
      makeCustomEpisodeLite(1, 'Show/a.xml'),
      makeCustomEpisodeLite(2, 'Show/Extras/b.xml'),
      makeCustomEpisodeLite(3, 'c.xml'),
    ]
    render()
    selectAll()

    toggle('folder-Show')
    expect(selection()).toMatchObject({ customEpisodes: [3] })

    toggle('folder-Show/Extras')
    toggle('season-custom')
    expect(selection()).toMatchObject({ customEpisodes: [1, 2, 3] })

    toggle('season-custom')
    expect(selection()).toMatchObject({ customEpisodes: [] })
  })

  it('unticks the hidden files and folders of a local folder with it', () => {
    library.episodes = []
    library.customEpisodes = [
      makeCustomEpisodeLite(1, 'Show/alpha.xml'),
      makeCustomEpisodeLite(2, 'Show/Extras/beta.xml'),
      makeCustomEpisodeLite(3, 'gamma.xml'),
    ]
    render()
    toggle('season-custom')
    render('alpha')
    toggle('folder-Show')
    render()

    expect(selection()).toMatchObject({ customEpisodes: [3] })
    expect(treeItem('folder-Show/Extras').getAttribute('aria-checked')).toBe(
      'false'
    )
  })
})
