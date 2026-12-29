import type { PopperProps } from '@mui/material'
import { Popper } from '@mui/material'
import { useDrag } from '@use-gesture/react'
import {
  type ReactElement,
  type Ref,
  type RefObject,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react'
import type { DragOffset } from '@/content/controller/ui/components/dragOffset'

interface RenderProps {
  bind: ReturnType<typeof useDrag>
  isDragging: boolean
}

export interface DraggableContainerMethods {
  resetOffset: () => void
}

interface DraggableContainerProps {
  anchorEl: PopperProps['anchorEl']
  children: (props: RenderProps) => ReactElement<unknown, string>
  sx?: PopperProps['sx']
  initialOffset: DragOffset
  ref?: Ref<DraggableContainerMethods>
  onTap?: (event: PointerEvent) => void
  onDragEnd?: (offset: DragOffset) => void
}

type RefOf<T> = T extends RefObject<infer U> ? U : never

type PopperInstance = RefOf<Exclude<PopperProps['popperRef'], undefined>>

const popperModifiers = [
  {
    name: 'offset',
    options: {
      offset: [0, 12],
    },
  },
  {
    name: 'flip',
    enabled: false,
    options: {
      altBoundary: false,
      rootBoundary: 'viewport',
      padding: 8,
    },
  },
  {
    name: 'preventOverflow',
    enabled: true,
    options: {
      altAxis: true,
      altBoundary: false,
      tether: false,
      rootBoundary: 'viewport',
      padding: 8,
    },
  },
]

export const DraggableContainer = ({
  anchorEl,
  children,
  sx,
  initialOffset,
  ref,
  onTap,
  onDragEnd,
}: DraggableContainerProps) => {
  const [isDragging, setIsDragging] = useState(false)
  const [popperInst, setPopperInst] = useState<PopperInstance | null>(null)
  // A new anchor replaces the instance before the state above catches up.
  const latestPopper = useRef<PopperInstance | null>(null)
  const trackPopper = useCallback((popper: PopperInstance | null) => {
    latestPopper.current = popper
    setPopperInst(popper)
  }, [])
  // Where the user wants the container. It can be out of reach for a while, so
  // translate holds the offset it actually has.
  const wantedOffset = useRef(initialOffset)
  const translate = useRef(initialOffset)
  const modifierRef = useRef(popperModifiers)

  const updatePosition = async (x: number, y: number) => {
    const popper = latestPopper.current
    if (!popper) {
      return
    }

    translate.current = { x, y }
    modifierRef.current[0].options.offset = [x, y]

    await popper.setOptions((options) => {
      return {
        ...options,
        modifiers: modifierRef.current,
      }
    })
    const state = await popper.update()
    if (popper !== latestPopper.current) {
      return
    }

    // When overflowing, the translate values will not reflect the actual position, so we need to adjust it by the overflow amount
    if (state.modifiersData?.preventOverflow) {
      translate.current = {
        x: x + state.modifiersData.preventOverflow.x,
        y: y - state.modifiersData.preventOverflow.y,
      }
    }
  }

  const reposition = () => {
    return updatePosition(wantedOffset.current.x, wantedOffset.current.y)
  }

  const dragBy = async (x: number, y: number, isStart: boolean) => {
    if (isStart) {
      // Popper moves the container on its own when the viewport changes, which
      // leaves translate out of date. With a delay set, useDrag always starts
      // a drag with an empty delta, so there is no movement to apply yet.
      await reposition()
      return
    }
    await updatePosition(translate.current.x + x, translate.current.y + y)
    wantedOffset.current = translate.current
  }

  const resetOffset = () => {
    wantedOffset.current = initialOffset
    void updatePosition(initialOffset.x, initialOffset.y)
  }

  useImperativeHandle(
    ref,
    () => ({
      resetOffset,
    }),
    [resetOffset]
  )

  useEffect(() => {
    if (!popperInst) {
      return
    }

    void reposition()

    // Popper does not notice its content growing, which would push the top out
    // of the viewport.
    const observer = new ResizeObserver(() => void reposition())
    observer.observe(popperInst.state.elements.popper)
    return () => observer.disconnect()
  }, [popperInst])

  const bind = useDrag(
    ({ down, first, tap, event, delta: [mx, my] }) => {
      if (tap) {
        onTap?.(event as PointerEvent)
      }
      if (down) {
        setIsDragging(true)
        void dragBy(mx, -my, first)
      } else {
        setIsDragging(false)
        onDragEnd?.({ ...wantedOffset.current })
      }
    },
    { delay: 1000 }
  )

  return (
    <Popper
      open={true}
      anchorEl={anchorEl}
      popperRef={trackPopper}
      placement="top-start"
      sx={{
        zIndex: 1402,
        userSelect: isDragging ? 'none' : 'auto',
        willChange: 'transform',
        ...sx,
      }}
    >
      {children({ bind, isDragging })}
    </Popper>
  )
}
