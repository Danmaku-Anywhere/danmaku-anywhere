import type {
  CustomEpisodeLite,
  DanmakuSourceType,
  EpisodeLite,
  GenericEpisodeLite,
  Season,
} from '@danmaku-anywhere/danmaku-model'
import { useEventCallback } from '@mui/material'
import { useRichTreeViewApiRef } from '@mui/x-tree-view/hooks'
import { RichTreeView } from '@mui/x-tree-view/RichTreeView'
import {
  type Ref,
  type RefObject,
  type SyntheticEvent,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react'
import { BOOKMARK_REFRESH_TTL_MS } from '@/common/bookmark/constants'
import { useBookmarkRefresh } from '@/common/bookmark/queries/useBookmarkRefresh'
import {
  DanmakuTreeContext,
  type DanmakuTreeContextMenuState,
  type MUITreePublicApi,
} from '@/common/components/DanmakuSelector/tree/DanmakuTreeContext'
import type { ExtendedTreeItem } from '@/common/components/DanmakuSelector/tree/ExtendedTreeItem'
import { DanmakuTreeItem } from '@/common/components/DanmakuSelector/tree/items/DanmakuTreeItem'
import { useDanmakuTree } from '@/common/components/DanmakuSelector/tree/useDanmakuTree'
import { usePersistedExpandedItems } from '@/common/components/DanmakuSelector/tree/usePersistedExpandedItems'
import {
  isCustomEpisode,
  isCustomSeason,
  splitCustomEpisodePath,
} from '@/common/danmaku/utils'
import { useNamingRules } from '@/common/options/localMatchingRule/useLocalMatchingRule'
import { EmptyDanmakuTree } from '../components/EmptyDanmakuTree'
import { NoMatchingDanmaku } from '../components/NoMatchingDanmaku'
import { libraryViewState } from './libraryViewState'

export interface DanmakuSelection {
  allEpisodes: GenericEpisodeLite[]
  episodes: EpisodeLite[]
  customEpisodes: CustomEpisodeLite[]
  seasons: Season[]
  count: number
}

function buildSelection(
  ids: string[],
  treeItemMap: Map<string, ExtendedTreeItem>
): DanmakuSelection {
  const allEpisodes: GenericEpisodeLite[] = []
  // regular episodes. if a season is selected, this will not include the episodes in the season
  const episodes: EpisodeLite[] = []
  const customEpisodes: CustomEpisodeLite[] = []
  const seasons: Season[] = []

  let count = 0

  const countedEpisodeIds = new Set<string>()
  const seasonEpisodeIds = new Set<string>()

  const countEpisode = (episodeId: string) => {
    if (countedEpisodeIds.has(episodeId)) {
      return
    }
    countedEpisodeIds.add(episodeId)
    count += 1
  }

  // first pass to build seasonEpisodeIds
  for (const id of ids) {
    const item = treeItemMap.get(id)
    if (!item) {
      continue
    }
    if (item.kind === 'season' && !isCustomSeason(item.data)) {
      seasons.push(item.data)
      const children = item.children ?? []
      for (const child of children) {
        if (child.kind !== 'episode') {
          continue
        }
        seasonEpisodeIds.add(child.id)
        countEpisode(child.id)
      }
    } else if (item.kind === 'episode') {
      allEpisodes.push(item.data)
    }
  }

  for (const id of ids) {
    const item = treeItemMap.get(id)
    if (!item || item.kind !== 'episode' || seasonEpisodeIds.has(id)) {
      continue
    }
    countEpisode(id)
    const episode = item.data

    if (!isCustomEpisode(episode)) {
      episodes.push(episode)
    } else {
      customEpisodes.push(episode)
    }
  }

  return {
    allEpisodes,
    episodes,
    customEpisodes,
    seasons,
    count,
  }
}

// Deleting a selected season also deletes its hidden episodes, follow and
// title mapping, so a season is selected only through its own checkbox and
// never because all of its visible episodes are.
const selectionPropagation = { descendants: true }

function containsAny(item: ExtendedTreeItem, ids: Set<string>): boolean {
  const children = item.children ?? []
  return children.some((child) => ids.has(child.id) || containsAny(child, ids))
}

// Works from the whole library, because a row's own children leave out what
// the filter hides.
function idsInRow(
  row: ExtendedTreeItem,
  episodes: EpisodeLite[],
  customEpisodes: CustomEpisodeLite[]
): Set<string> {
  const ids = new Set([row.id])
  if (row.kind === 'season' && !isCustomSeason(row.data)) {
    for (const episode of episodes) {
      if (episode.seasonId === row.data.id) {
        ids.add(`episode-${episode.id}`)
      }
    }
    return ids
  }

  const rowPath = row.kind === 'folder' ? `${row.folderPath}/` : ''
  for (const episode of customEpisodes) {
    const { parts, folderPath } = splitCustomEpisodePath(episode.title)
    if (!`${folderPath}/`.startsWith(rowPath)) {
      continue
    }
    ids.add(`custom-episode-${episode.id}`)
    for (let depth = 1; depth <= parts.length; depth++) {
      ids.add(`folder-${parts.slice(0, depth).join('/')}`)
    }
  }
  return ids
}

function withoutPartlyUntickedParents(
  ids: string[],
  previousIds: string[],
  treeItemMap: Map<string, ExtendedTreeItem>
): string[] {
  const selected = new Set(ids)
  const unticked = new Set(previousIds.filter((id) => !selected.has(id)))
  return ids.filter((id) => {
    const item = treeItemMap.get(id)
    return !item || !containsAny(item, unticked)
  })
}

export interface DanmakuTreeApi {
  getSelectedEpisodes: () => DanmakuSelection
  clearSelection: () => void
  selectAll: () => void
}

interface DanmakuSelectorProps {
  filter: string
  typeFilter: DanmakuSourceType[]
  onSelect: (value: GenericEpisodeLite) => void
  onViewDanmaku: (value: GenericEpisodeLite) => void
  onSelectionChange?: (selection: string[]) => void
  onImport: () => void
  onGoSearch: () => void
  onClearFilter: () => void
  isConnected?: boolean
  canMount?: boolean
  multiselect?: boolean
  ref: Ref<DanmakuTreeApi>
}

export const DanmakuTree = ({
  filter,
  typeFilter,
  onSelect,
  onViewDanmaku,
  onSelectionChange,
  canMount = true,
  multiselect = false,
  onImport,
  onGoSearch,
  onClearFilter,
  isConnected = false,
  ref,
}: DanmakuSelectorProps): React.ReactElement => {
  const [selectedNodeIds, setSelectedNodeIds] = useState<string[]>([])
  const [contextMenu, setContextMenu] =
    useState<DanmakuTreeContextMenuState | null>(null)

  const { treeItems, treeItemMap, bookmarks, episodes, customEpisodes } =
    useDanmakuTree(filter, typeFilter)

  const apiRef = useRichTreeViewApiRef()
  const bookmarkRefresh = useBookmarkRefresh({ silent: true })
  const refreshedRef = useRef(new Set<number>())
  const { expandedItems, handleExpandedItemsChange: persistExpandedItems } =
    usePersistedExpandedItems()

  // Filter out stale IDs from deleted seasons/folders
  const validExpandedItems = useMemo(() => {
    return expandedItems.filter((id) => treeItemMap.has(id))
  }, [expandedItems, treeItemMap])

  const bookmarkBySeasonId = useMemo(() => {
    return new Map(bookmarks.map((b) => [b.seasonId, b]))
  }, [bookmarks])

  const handleExpandedItemsChange = useEventCallback(
    (_event: SyntheticEvent | null, itemIds: string[]) => {
      persistExpandedItems(itemIds)

      for (const itemId of itemIds) {
        const item = treeItemMap.get(itemId)
        if (!item || item.kind !== 'season' || !item.bookmarked) {
          continue
        }
        const bookmark = bookmarkBySeasonId.get(item.data.id)
        if (!bookmark || refreshedRef.current.has(bookmark.id)) {
          continue
        }
        if (Date.now() - bookmark.lastRefreshed > BOOKMARK_REFRESH_TTL_MS) {
          refreshedRef.current.add(bookmark.id)
          bookmarkRefresh.mutate(bookmark.id)
        }
      }
    }
  )

  useImperativeHandle(
    ref,
    () => ({
      getSelectedEpisodes: () => {
        return buildSelection(selectedNodeIds, treeItemMap)
      },
      clearSelection: () => {
        setSelectedNodeIds([])
        onSelectionChange?.([])
      },
      selectAll: () => {
        const episodeIds: string[] = []
        function collectEpisodes(items: ExtendedTreeItem[]) {
          for (const item of items) {
            if (item.kind === 'episode') {
              episodeIds.push(item.id)
            }
            if (item.children) {
              collectEpisodes(item.children)
            }
          }
        }
        collectEpisodes(treeItems)
        setSelectedNodeIds(episodeIds)
        onSelectionChange?.(episodeIds)
      },
    }),
    [selectedNodeIds, treeItemMap, onSelectionChange, treeItems]
  )

  const changeSelection = (ids: string[]) => {
    const newIds = withoutPartlyUntickedParents(
      ids,
      selectedNodeIds,
      treeItemMap
    )
    setSelectedNodeIds(newIds)
    onSelectionChange?.(newIds)
  }

  const untickRow = useEventCallback(
    (event: SyntheticEvent, itemId: string) => {
      // The tree starts the next shift range at the last item it changed itself.
      apiRef.current?.setItemSelection({
        event,
        itemId,
        keepExistingSelection: true,
        shouldBeSelected: false,
      })
      const row = treeItemMap.get(itemId)
      if (!row) {
        return
      }
      const unticked = idsInRow(row, episodes, customEpisodes)
      changeSelection(selectedNodeIds.filter((id) => !unticked.has(id)))
    }
  )

  const handleSelectedItemsChange = (
    event: SyntheticEvent | null,
    ids: string | string[] | null
  ) => {
    if (multiselect) {
      changeSelection(Array.isArray(ids) ? ids : ids ? [ids] : [])
      return
    }
    if (!canMount) {
      return
    }
    // Single select
    if (typeof ids === 'string') {
      const item = treeItemMap.get(ids)
      if (item && item.kind === 'episode') {
        onSelect(item.data)
        setSelectedNodeIds([ids])
      }
    }
  }

  const { rules: namingRules } = useNamingRules()

  const namingRuleByFolderPath = useMemo(
    () => new Map(namingRules.map((rule) => [rule.folderPath, rule])),
    [namingRules]
  )

  const contextValue = useMemo(
    () => ({
      itemMap: treeItemMap,
      setViewingDanmaku: onViewDanmaku,
      untickRow,
      apiRef: apiRef as RefObject<MUITreePublicApi>,
      isMultiSelect: multiselect,
      contextMenu,
      setContextMenu,
      namingRuleByFolderPath,
    }),
    [
      treeItemMap,
      apiRef,
      onViewDanmaku,
      untickRow,
      multiselect,
      contextMenu,
      namingRuleByFolderPath,
    ]
  )

  const viewState = libraryViewState({
    visibleItemCount: treeItems.length,
    libraryItemCount:
      episodes.length + customEpisodes.length + bookmarks.length,
    filter,
    typeFilter,
  })

  if (viewState === 'noMatch') {
    return <NoMatchingDanmaku query={filter} onClearFilter={onClearFilter} />
  }

  if (viewState === 'empty') {
    return (
      <EmptyDanmakuTree
        onImport={onImport}
        onGoSearch={onGoSearch}
        showMountHint={isConnected}
      />
    )
  }

  return (
    <DanmakuTreeContext.Provider value={contextValue}>
      <RichTreeView
        items={treeItems}
        multiSelect={multiselect}
        checkboxSelection={multiselect}
        expandedItems={validExpandedItems}
        selectedItems={
          multiselect ? selectedNodeIds : selectedNodeIds[0] || null
        }
        selectionPropagation={selectionPropagation}
        onSelectedItemsChange={handleSelectedItemsChange}
        onExpandedItemsChange={handleExpandedItemsChange}
        isItemSelectionDisabled={(item) => item.kind === 'stub'}
        slots={{ item: DanmakuTreeItem }}
        apiRef={apiRef}
      />
    </DanmakuTreeContext.Provider>
  )
}
