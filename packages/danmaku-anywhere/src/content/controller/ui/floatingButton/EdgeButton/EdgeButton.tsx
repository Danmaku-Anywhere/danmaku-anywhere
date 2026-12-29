import { Add } from '@mui/icons-material'
import type { PopoverVirtualElement } from '@mui/material'
import {
  ClickAwayListener,
  Fade,
  keyframes,
  styled,
  useMediaQuery,
} from '@mui/material'
import type { FocusEvent, KeyboardEvent, MouseEvent } from 'react'
import { useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { getTrackingService } from '@/common/telemetry/getTrackingService'
import { useWindowActive } from '@/content/common/hooks/useWindowActive'
import { FabContextMenu } from '../components/FabContextMenu'
import { FabLoadingIndicator } from '../components/FabLoadingIndicator'
import { useFabContextMenu } from '../hooks/useFabContextMenu'
import { type FabColor, useFabStatus } from '../hooks/useFabStatus'
import { keyboardToggleProps } from '../keyboardToggleProps'
import {
  BUTTON_INSET,
  BUTTON_SIZE,
  getHomeCenter,
  getWindowAnchor,
  HIT_HEIGHT,
  HIT_WIDTH,
  hitAreaTop,
  isNearEdge,
  TAB_HEIGHT,
  TAB_WIDTH,
  toEdgePlace,
} from './edgeGeometry'
import {
  dotTransition,
  faceTransitions,
  iconTransitions,
  MOTION_ALLOWED,
  PULSE_TIMING,
  RING_TIMING,
  springStyle,
} from './edgeMotion'
import { useEdgeDrag } from './useEdgeDrag'
import { useEdgePlace } from './useEdgePlace'
import { useHoverIntent } from './useHoverIntent'

const KEYBOARD_STEP = 10

const pulse = keyframes({ '50%': { opacity: 0.45 } })
const appear = keyframes({ from: { opacity: 0 } })

const HitArea = styled('button')({
  ...springStyle,
  position: 'fixed',
  zIndex: 1401,
  width: HIT_WIDTH.out,
  height: HIT_HEIGHT,
  margin: 0,
  padding: 0,
  border: 0,
  background: 'none',
  outline: 0,
  cursor: 'pointer',
  touchAction: 'none',
  userSelect: 'none',
  WebkitTapHighlightColor: 'transparent',
  '&[data-side="left"]': { left: 0 },
  '&[data-side="right"]': { right: 0 },
  '&[data-rest]': {
    width: HIT_WIDTH.rest,
    '@media (hover: none)': { width: HIT_WIDTH.restTouch },
  },
  '&[data-lifted]': { cursor: 'grabbing' },
})

const Face = styled('span', {
  shouldForwardProp: (prop) => prop !== 'color',
})<{ color: FabColor }>(({ color, theme }) => {
  const outline = `0 0 0 1px ${theme.palette.divider}`

  return {
    position: 'absolute',
    top: (HIT_HEIGHT - BUTTON_SIZE) / 2,
    width: BUTTON_SIZE,
    height: BUTTON_SIZE,
    borderRadius: BUTTON_SIZE / 2,
    display: 'grid',
    placeItems: 'center',
    color: theme.palette[color].contrastText,
    backgroundColor: theme.palette[color].main,
    boxShadow: `0 3px 10px rgba(0, 0, 0, 0.33), ${outline}`,
    '[data-side="left"] > &': { left: BUTTON_INSET },
    '[data-side="right"] > &': { right: BUTTON_INSET },
    '[data-rest] > &': {
      top: (HIT_HEIGHT - TAB_HEIGHT) / 2,
      width: TAB_WIDTH,
      height: TAB_HEIGHT,
      boxShadow: `0 1px 4px rgba(0, 0, 0, 0.27), ${outline}`,
    },
    '[data-rest][data-side="left"] > &': {
      left: 0,
      borderRadius: '0 8px 8px 0',
    },
    '[data-rest][data-side="right"] > &': {
      right: 0,
      borderRadius: '8px 0 0 8px',
    },
    // Emotion takes a selector that starts with a colon as a state of the face
    // itself, hence the star. The two rings contrast with each other, so that
    // one of them stands out on a light and on a dark page.
    '*:focus-visible > &': {
      outline: `2px solid ${theme.palette.secondaryInk}`,
      outlineOffset: 2,
      boxShadow: `0 0 0 2px ${theme.palette.background.paper}`,
    },
    '*:active > &': { transform: 'scale(0.86)' },
    '[data-lifted] > &': {
      transform: 'scale(1.1)',
      boxShadow: `0 10px 24px rgba(0, 0, 0, 0.4), ${outline}`,
    },
    [MOTION_ALLOWED]: {
      transition: faceTransitions.out,
      '[data-rest] > &': { transition: faceTransitions.rest },
      '*:active > &': { transition: faceTransitions.pressed },
      '[data-rest][data-loading] > &': {
        animation: `${pulse} ${PULSE_TIMING}`,
      },
    },
  }
})

const PlusIcon = styled(Add)({
  fontSize: 24,
  transform: 'rotate(0deg) scale(1)',
  '[data-open] &': { transform: 'rotate(45deg) scale(1)' },
  '[data-rest] &': { transform: 'rotate(-135deg) scale(0.2)', opacity: 0 },
  [MOTION_ALLOWED]: {
    transition: iconTransitions.out,
    '[data-rest] &': { transition: iconTransitions.rest },
  },
})

const SetupDot = styled('span')(({ theme }) => ({
  position: 'absolute',
  top: -1,
  width: 10,
  height: 10,
  borderRadius: '50%',
  backgroundColor: theme.palette.warning.main,
  boxShadow: `0 0 0 1.5px ${theme.palette.background.paper}`,
  transform: 'scale(0)',
  '[data-incomplete] &': { transform: 'scale(1)' },
  '[data-side="left"] &': { right: -1 },
  '[data-side="right"] &': { left: -1 },
  '[data-rest] &': { top: -4 },
  '[data-rest][data-side="left"] &': { right: -4 },
  '[data-rest][data-side="right"] &': { left: -4 },
  [MOTION_ALLOWED]: { transition: dotTransition },
}))

const Ring = styled('span')({
  position: 'absolute',
  inset: 0,
  [MOTION_ALLOWED]: { animation: `${appear} ${RING_TIMING}` },
})

interface EdgeButtonProps {
  isOpen: boolean
  onToggle: () => void
  onWindowAnchorChange: (anchor: PopoverVirtualElement) => void
}

export function EdgeButton({
  isOpen,
  onToggle,
  onWindowAnchorChange,
}: EdgeButtonProps) {
  const { t } = useTranslation()
  const { color, isLoading, isIncomplete, isPicking } = useFabStatus()
  const isWindowActive = useWindowActive()
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)')

  const hitAreaRef = useRef<HTMLButtonElement>(null)
  const faceRef = useRef<HTMLSpanElement>(null)
  const { place, movePlace } = useEdgePlace()
  const menu = useFabContextMenu()
  const menuCameFromPress = useRef(false)
  const { isHovered, hoverProps, endHover } = useHoverIntent()
  const [isKeyboardFocused, setIsKeyboardFocused] = useState(false)

  const isInUse = isOpen || menu.isOpen || isKeyboardFocused

  const { bind, phase } = useEdgeDrag({
    hitAreaRef,
    faceRef,
    side: place.side,
    isOut: isInUse || isHovered,
    reducedMotion,
    onTap: handleTap,
    onGrab: menu.close,
    onDrop: (dropped, pointer) => {
      // Firefox reports no leave when the button flies off a pointer that
      // keeps still.
      if (!isNearEdge(pointer, dropped.side)) {
        endHover()
      }
      movePlace(dropped.side, dropped.y)
      getTrackingService().track('dragFabEnd', dropped)
    },
  })

  const isMoving = phase !== 'still'
  const isOut = isInUse || isHovered || isMoving
  const isVisible = !isPicking && (isWindowActive || isInUse || isMoving)

  const wasOpen = useRef(isOpen)
  useLayoutEffect(() => {
    if (isOpen && !wasOpen.current && hitAreaRef.current) {
      onWindowAnchorChange(getWindowAnchor(hitAreaRef.current, place.side))
    }
    wasOpen.current = isOpen
  }, [isOpen])

  function handleTap() {
    // Lifting the finger after a long press that opened the menu.
    if (menuCameFromPress.current) {
      return
    }
    menu.close()
    onToggle()
  }

  function handlePointerDown() {
    menuCameFromPress.current = false
    setIsKeyboardFocused(false)
  }

  function handleContextMenu(event: MouseEvent<HTMLElement>) {
    menuCameFromPress.current = true
    menu.handleContextMenu(event)
  }

  function handleArrow(event: KeyboardEvent<HTMLElement>) {
    if (event.ctrlKey || event.altKey || event.metaKey) {
      return
    }
    const center = getHomeCenter(event.currentTarget, place.side)
    const moves: Record<string, () => void> = {
      ArrowLeft: () => movePlace('left', place.y),
      ArrowRight: () => movePlace('right', place.y),
      ArrowUp: () => {
        const { y } = toEdgePlace({ ...center, y: center.y - KEYBOARD_STEP })
        movePlace(place.side, y)
      },
      ArrowDown: () => {
        const { y } = toEdgePlace({ ...center, y: center.y + KEYBOARD_STEP })
        movePlace(place.side, y)
      },
    }
    const move = moves[event.key]
    if (move) {
      event.preventDefault()
      event.stopPropagation()
      move()
    }
  }

  const toggleProps = keyboardToggleProps(() => {
    menu.close()
    onToggle()
  })

  return (
    <ClickAwayListener onClickAway={menu.close}>
      <div>
        <Fade in={isVisible} timeout={reducedMotion ? 0 : undefined}>
          <HitArea
            {...bind()}
            {...hoverProps}
            {...toggleProps}
            ref={hitAreaRef}
            type="button"
            data-testid="floating-button"
            data-side={place.side}
            data-rest={isOut ? undefined : ''}
            data-open={isOpen ? '' : undefined}
            data-lifted={phase === 'dragging' ? '' : undefined}
            data-loading={isLoading ? '' : undefined}
            data-incomplete={isIncomplete ? '' : undefined}
            aria-label={t('floatingButton.label', 'Open Danmaku Anywhere')}
            aria-expanded={isOpen}
            style={{
              top: hitAreaTop(place.y),
              pointerEvents: isVisible ? 'auto' : 'none',
              // Fade hides what it faded out, and then Tab would skip it.
              visibility: isPicking ? 'hidden' : 'visible',
            }}
            onPointerDownCapture={handlePointerDown}
            onContextMenu={handleContextMenu}
            onKeyDown={(event) => {
              toggleProps.onKeyDown(event)
              handleArrow(event)
            }}
            onFocus={(event: FocusEvent<HTMLElement>) => {
              setIsKeyboardFocused(
                event.currentTarget.matches(':focus-visible')
              )
            }}
            onBlur={() => setIsKeyboardFocused(false)}
          >
            <Face ref={faceRef} color={color}>
              {isOut && (
                <Ring>
                  <FabLoadingIndicator isLoading={isLoading} />
                </Ring>
              )}
              <PlusIcon />
              <SetupDot />
            </Face>
          </HitArea>
        </Fade>
        <FabContextMenu
          open={menu.isOpen}
          anchorEl={menu.anchorEl}
          sx={{ zIndex: 1402 }}
        />
      </div>
    </ClickAwayListener>
  )
}
