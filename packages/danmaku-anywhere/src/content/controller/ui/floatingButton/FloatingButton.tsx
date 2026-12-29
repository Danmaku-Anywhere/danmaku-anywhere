import type { PopoverVirtualElement } from '@mui/material'
import {
  Badge,
  ClickAwayListener,
  Fab,
  Fade,
  SpeedDialIcon,
  styled,
} from '@mui/material'
import { forwardRef, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useMergeRefs } from '@/common/hooks/useMergeRefs'
import { createVirtualElement } from '@/common/utils/utils'
import { useWindowActive } from '@/content/common/hooks/useWindowActive'
import { DraggableContainer } from '@/content/controller/ui/components/DraggableContainer'
import { FabContextMenu } from '@/content/controller/ui/floatingButton/components/FabContextMenu'
import { FabLoadingIndicator } from '@/content/controller/ui/floatingButton/components/FabLoadingIndicator'
import { useFabContextMenu } from './hooks/useFabContextMenu'
import { useFabStatus } from './hooks/useFabStatus'
import { usePersistedFabPosition } from './hooks/usePersistedFabPosition'
import { keyboardToggleProps } from './keyboardToggleProps'

interface FloatingButtonProps {
  onOpen: (virtualElement: PopoverVirtualElement) => void
  isOpen: boolean
}

const StyledFab = styled(Fab, {
  shouldForwardProp: (prop) => prop !== 'hover',
})<{ hover: boolean }>(({ hover, theme }) => ({
  transition: 'transform 0.2s ease-in-out',
  transform: hover ? 'rotate(45deg)' : 'rotate(0deg)',
  touchAction: 'none',
  '& .MuiSvgIcon-root': {
    fontSize: theme.typography.pxToRem(24),
  },
}))

const useInitialAnchor = () => {
  const left = 32
  const bottom = window.innerHeight - 128

  return useRef(createVirtualElement(left, bottom))
}

export const FloatingButton = forwardRef<
  HTMLButtonElement,
  FloatingButtonProps
>(({ onOpen, isOpen }: FloatingButtonProps, ref) => {
  const { t } = useTranslation()
  const { color, isLoading, isIncomplete, isPicking } = useFabStatus()

  const showFab = useWindowActive()

  const menu = useFabContextMenu()
  const [fabHover, setFabHover] = useState(false)

  const fabAnchor = useInitialAnchor()

  const { initialOffset, handleDragEnd } = usePersistedFabPosition({
    x: 0,
    y: 0,
  })

  const handleTap = (x: number, y: number) => {
    menu.close()
    const virtualElement = createVirtualElement(x, y)
    onOpen(virtualElement)
  }

  const toggleProps = keyboardToggleProps((button) => {
    const { left, top, width, height } = button.getBoundingClientRect()
    handleTap(left + width / 2, top + height / 2)
  })

  const fabRef = useRef<HTMLButtonElement>(null)

  const mergedFabRefs = useMergeRefs(fabRef, ref)

  const isIn = !isPicking && (showFab || isOpen || menu.isOpen)

  return (
    <ClickAwayListener onClickAway={menu.close}>
      <div>
        <DraggableContainer
          anchorEl={fabAnchor.current}
          initialOffset={initialOffset}
          sx={{
            zIndex: 1401,
          }}
          onTap={(e) => {
            handleTap(e.clientX, e.clientY)
          }}
          onDragEnd={handleDragEnd}
        >
          {({ bind }) => {
            return (
              <Fade
                in={isIn}
                unmountOnExit={false}
                style={{
                  pointerEvents: isIn ? 'auto' : 'none',
                }}
              >
                <div
                  {...bind()}
                  style={{
                    touchAction: 'none',
                  }}
                >
                  <Badge
                    color="warning"
                    variant="dot"
                    invisible={!isIncomplete}
                    sx={{
                      '& .MuiBadge-badge': {
                        zIndex: 1402,
                      },
                    }}
                  >
                    <StyledFab
                      size="small"
                      data-testid="floating-button"
                      aria-label={t(
                        'floatingButton.label',
                        'Open Danmaku Anywhere'
                      )}
                      aria-expanded={isOpen}
                      onContextMenu={menu.handleContextMenu}
                      {...toggleProps}
                      ref={mergedFabRefs}
                      color={color}
                      hover={fabHover}
                      onMouseOver={() => setFabHover(true)}
                      onMouseOut={() => setFabHover(false)}
                    >
                      <SpeedDialIcon />
                      <FabLoadingIndicator isLoading={isLoading} />
                    </StyledFab>
                  </Badge>
                </div>
              </Fade>
            )
          }}
        </DraggableContainer>
        <FabContextMenu
          open={menu.isOpen}
          anchorEl={menu.anchorEl}
          sx={{ zIndex: 1402 }}
        />
      </div>
    </ClickAwayListener>
  )
})

FloatingButton.displayName = 'FloatingButton'
