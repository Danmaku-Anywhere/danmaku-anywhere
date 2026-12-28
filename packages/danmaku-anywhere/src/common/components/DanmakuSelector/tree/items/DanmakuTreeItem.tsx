import { styled } from '@mui/material'
import type { TreeViewCancellableEvent } from '@mui/x-tree-view/models'
import {
  TreeItemCheckbox,
  TreeItemContent,
  TreeItemGroupTransition,
  TreeItemIconContainer,
  TreeItemLabel,
  TreeItemRoot,
} from '@mui/x-tree-view/TreeItem'
import { TreeItemDragAndDropOverlay } from '@mui/x-tree-view/TreeItemDragAndDropOverlay'
import { TreeItemIcon } from '@mui/x-tree-view/TreeItemIcon'
import { TreeItemProvider } from '@mui/x-tree-view/TreeItemProvider'
import {
  useTreeItem,
  type UseTreeItemParameters,
} from '@mui/x-tree-view/useTreeItem'
import { forwardRef, type Ref, useMemo, useState } from 'react'
import {
  type MUITreePublicApi,
  useDanmakuTreeContext,
} from '@/common/components/DanmakuSelector/tree/DanmakuTreeContext'
import type { ExtendedTreeItem } from '@/common/components/DanmakuSelector/tree/ExtendedTreeItem'
import { EpisodeTreeItem } from '@/common/components/DanmakuSelector/tree/items/EpisodeTreeItem'
import { SeasonTreeItem } from '@/common/components/DanmakuSelector/tree/items/SeasonTreeItem'
import { DanmakuContextMenu } from '@/common/components/DanmakuSelector/tree/menus/DanmakuContextMenu'
import { isCustomSeason } from '@/common/danmaku/utils'
import { useLongPress } from '@/common/hooks/useLongPress'
import { FolderTreeItem } from './FolderTreeItem'
import { StubEpisodeTreeItem } from './StubEpisodeTreeItem'

const StyledTreeRoot = styled(TreeItemRoot)({
  position: 'relative',
})

const StyledTreeContent = styled(TreeItemContent)({
  height: '40px',
  paddingRight: '32px',
  // pan-y preserves native vertical scroll of the enclosing tree container
  touchAction: 'pan-y',
})

function areAllEpisodesTicked(
  item: ExtendedTreeItem,
  api: MUITreePublicApi
): boolean {
  if (item.kind === 'episode') {
    return api.getItemSelection(item.id) === 'selected'
  }
  const children = item.children ?? []
  return children.every(
    (child) => child.kind === 'stub' || areAllEpisodesTicked(child, api)
  )
}

interface CustomTreeItemProps
  extends
    Omit<UseTreeItemParameters, 'rootRef'>,
    Omit<React.HTMLAttributes<HTMLLIElement>, 'onFocus'> {}

export const DanmakuTreeItem = forwardRef(function CustomTreeItem(
  props: CustomTreeItemProps,
  ref: Ref<HTMLLIElement>
) {
  const { id, itemId, label, disabled, children, ...other } = props

  const [hovering, setHovering] = useState(false)

  const {
    getContextProviderProps,
    getRootProps,
    getContentProps,
    getIconContainerProps,
    getCheckboxProps,
    getLabelProps,
    getGroupTransitionProps,
    getDragAndDropOverlayProps,
    status,
  } = useTreeItem({ id, itemId, children, label, disabled, rootRef: ref })

  const {
    itemMap,
    apiRef,
    isMultiSelect,
    contextMenu,
    setContextMenu,
    namingRuleByFolderPath,
  } = useDanmakuTreeContext()

  const item = itemMap.get(itemId)
  const isSeason = item?.kind === 'season'
  const isCustomSeasonItem = isSeason ? isCustomSeason(item.data) : false

  function handleMouseEnter() {
    setHovering(true)
  }

  function handleMouseLeave() {
    setHovering(false)
  }

  function handleContentClick() {
    if (isMultiSelect && !isSeason && item?.kind !== 'folder') {
      apiRef?.current?.setItemSelection({ itemId, keepExistingSelection: true })
    }
  }

  // A row whose visible episodes are all ticked shows the partial mark, and the
  // tree would select the whole row on the next toggle. The user is taking it
  // out of the selection, so untick the episodes instead.
  function clearFullyTickedRow(
    event: React.SyntheticEvent & TreeViewCancellableEvent
  ): boolean {
    const api = apiRef?.current
    if (!item || !api || !status.indeterminate) {
      return false
    }
    if (!areAllEpisodesTicked(item, api)) {
      return false
    }
    event.defaultMuiPrevented = true
    api.setItemSelection({
      event,
      itemId,
      keepExistingSelection: true,
      shouldBeSelected: false,
    })
    return true
  }

  function handleCheckboxChange(event: React.ChangeEvent<HTMLInputElement>) {
    const { nativeEvent } = event
    if (nativeEvent instanceof MouseEvent && nativeEvent.shiftKey) {
      return
    }
    clearFullyTickedRow(event)
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLLIElement>) {
    // The keydown also reaches the rows this one is nested in.
    if (event.target !== event.currentTarget) {
      return
    }
    if (event.key === ' ' && !event.shiftKey && clearFullyTickedRow(event)) {
      event.preventDefault()
    }
  }

  const handleContextMenu = (event: React.MouseEvent) => {
    event.preventDefault()
    event.stopPropagation()
    setContextMenu({
      itemId,
      position: {
        top: event.clientY,
        left: event.clientX,
      },
    })
  }

  const customLabel = useMemo(() => {
    if (!item) {
      return label
    }
    if (isSeason) {
      const children = item.children ?? []
      const fetchedCount = children.filter((c) => c.kind === 'episode').length
      const stubCount = children.filter((c) => c.kind === 'stub').length
      return (
        <SeasonTreeItem
          season={item.data}
          providerName={item.providerName}
          orphaned={item.orphaned}
          fetchedCount={fetchedCount}
          stubCount={stubCount}
          bookmarked={item.bookmarked}
        />
      )
    }
    if (item.kind === 'folder') {
      const namingRule = namingRuleByFolderPath.get(item.folderPath)
      return (
        <FolderTreeItem
          label={item.label}
          childrenCount={item.children?.length}
          namingRuleTitle={namingRule?.title}
        />
      )
    }
    if (item.kind === 'stub') {
      return (
        <StubEpisodeTreeItem
          stub={item.data}
          season={item.season}
          label={item.label}
        />
      )
    }
    return <EpisodeTreeItem episode={item.data} label={item.label} />
  }, [item, label, namingRuleByFolderPath])

  const bindLongPress = useLongPress({
    onLongPress: ({ xy }) => {
      setContextMenu({
        itemId,
        position: {
          top: xy[1],
          left: xy[0],
        },
      })
    },
  })

  return (
    <TreeItemProvider {...getContextProviderProps()}>
      <StyledTreeRoot
        {...getRootProps({
          ...other,
          onMouseEnter: handleMouseEnter,
          onMouseLeave: handleMouseLeave,
          onKeyDown: handleKeyDown,
          sx: {
            borderBottom: (theme) =>
              isCustomSeasonItem
                ? `1px solid ${theme.palette.divider}`
                : undefined,
          },
        })}
        data-testid={`tree-item-${itemId}`}
      >
        <StyledTreeContent
          status={status}
          {...getContentProps({
            ...bindLongPress(),
            onClick: handleContentClick,
            onContextMenu: handleContextMenu,
          })}
        >
          <TreeItemIconContainer
            {...getIconContainerProps()}
            data-testid={`tree-item-expand-${itemId}`}
          >
            <TreeItemIcon status={status} />
          </TreeItemIconContainer>
          <TreeItemCheckbox
            {...getCheckboxProps({ onChange: handleCheckboxChange })}
            size="small"
          />
          <TreeItemLabel {...getLabelProps()}>{customLabel}</TreeItemLabel>
          <TreeItemDragAndDropOverlay {...getDragAndDropOverlayProps()} />
        </StyledTreeContent>
        {item && (hovering || contextMenu?.itemId === itemId) && (
          <DanmakuContextMenu item={item} />
        )}
        {children && <TreeItemGroupTransition {...getGroupTransitionProps()} />}
      </StyledTreeRoot>
    </TreeItemProvider>
  )
})
