import type { PopoverVirtualElement } from '@mui/material'
import type { MouseEvent } from 'react'
import { useState } from 'react'
import { routeContextMenu } from '@/common/contextMenu/routeContextMenu'
import { createVirtualElement } from '@/common/utils/utils'

export function useFabContextMenu() {
  const [anchorEl, setAnchorEl] = useState<PopoverVirtualElement | null>(null)

  function close() {
    setAnchorEl(null)
  }

  function handleContextMenu(event: MouseEvent<HTMLElement>) {
    routeContextMenu(event, {
      isOpen: () => anchorEl !== null,
      open: () =>
        setAnchorEl(createVirtualElement(event.clientX, event.clientY)),
      close,
    })
  }

  return { anchorEl, isOpen: anchorEl !== null, close, handleContextMenu }
}
