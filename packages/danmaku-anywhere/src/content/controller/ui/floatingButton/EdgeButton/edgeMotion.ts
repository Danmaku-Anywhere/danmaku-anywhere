export const HOVER_IN_MS = 60
export const HOVER_OUT_MS = 350

const MORPH_MS = 560
const ICON_DELAY_MS = 40
const TUCK_MS = 300
const TUCK_EASING = 'cubic-bezier(0.3, 1.35, 0.5, 1)'
const PRESS_MS = 90
const RELEASE_MS = 340
const COLOR = '200ms ease'

const FLIGHT_MIN_MS = 200
const FLIGHT_MAX_MS = 420
const FLIGHT_MS_PER_PX = 0.35
const FLIGHT_EASING = 'cubic-bezier(0.3, 0, 0.7, 1)'
const SQUASH_MS = 460

const SPRING =
  'linear(0,0.035,0.125,0.251,0.397,0.547,0.691,0.821,0.931,1.019,1.085,1.129,1.154,1.163,1.159,1.145,1.125,1.102,1.077,1.054,1.032,1.014,0.999,0.987,0.98,0.975,0.974,0.974,0.976,0.979,0.983,0.987,0.991,0.994,0.997,1,1.002,1.003,1.004,1.004,1)'
const SPRING_VAR = '--da-edge-spring'

export const MOTION_ALLOWED = '@media (prefers-reduced-motion: no-preference)'

// Goes on an ancestor of everything that uses the transitions below. Browsers
// without linear() keep the cubic-bezier, which overshoots once.
export const springStyle = {
  [SPRING_VAR]: 'cubic-bezier(0.34, 1.56, 0.64, 1)',
  '@supports (transition-timing-function: linear(0, 1))': {
    [SPRING_VAR]: SPRING,
  },
}

function animated(properties: string[], timing: string): string[] {
  return properties.map((property) => `${property} ${timing}`)
}

const shape = ['left', 'right', 'top', 'width', 'height']
const spring = `var(${SPRING_VAR})`
const colors = animated(['background-color', 'box-shadow'], COLOR)

export const faceTransitions = {
  out: [
    ...animated(shape, `${MORPH_MS}ms ${spring}`),
    'border-radius 220ms ease-out',
    `transform ${RELEASE_MS}ms ${spring}`,
    ...colors,
  ].join(),
  rest: [
    ...animated(shape, `${TUCK_MS}ms ${TUCK_EASING}`),
    `border-radius 240ms ${TUCK_EASING}`,
    `transform ${RELEASE_MS}ms ${spring}`,
    ...colors,
  ].join(),
  pressed: [
    ...animated(shape, `${MORPH_MS}ms ${spring}`),
    'border-radius 220ms ease-out',
    `transform ${PRESS_MS}ms ease-out`,
    ...colors,
  ].join(),
}

export const iconTransitions = {
  out: `transform ${MORPH_MS}ms ${spring} ${ICON_DELAY_MS}ms, opacity 120ms ease ${ICON_DELAY_MS}ms`,
  rest: 'transform 200ms ease, opacity 80ms ease',
}

export const dotTransition = `transform ${TUCK_MS}ms ${spring}`

export const PULSE_TIMING = '1.2s ease-in-out infinite'
// Waits until the tab has grown wide enough to sit inside the ring.
export const RING_TIMING = '150ms ease 200ms backwards'

export interface Point {
  x: number
  y: number
}

interface Flight {
  hitArea: HTMLElement
  face: HTMLElement
  // Where the button was let go, relative to its place at the edge.
  from: Point
  // How far the button hits past its place, negative towards the left.
  push: number
  onLanded: () => void
}

/** Returns a function that stops the flight where the button belongs. */
export function flyToEdge({ hitArea, face, from, push, onLanded }: Flight) {
  const distance = Math.hypot(from.x, from.y)
  let squash: Animation | undefined

  const flight = hitArea.animate(
    [
      { transform: `translate(${from.x}px, ${from.y}px)` },
      { transform: 'translate(0px, 0px)' },
    ],
    {
      duration: Math.min(
        FLIGHT_MIN_MS + distance * FLIGHT_MS_PER_PX,
        FLIGHT_MAX_MS
      ),
      easing: FLIGHT_EASING,
    }
  )
  flight.onfinish = () => {
    squash = face.animate(
      [
        { transform: 'translateX(0px) scale(1, 1)' },
        {
          transform: `translateX(${push}px) scale(0.72, 1.2)`,
          offset: 0.2,
          easing: 'ease-out',
        },
        { transform: 'translateX(0px) scale(1.12, 0.92)', offset: 0.48 },
        { transform: 'translateX(0px) scale(0.97, 1.03)', offset: 0.74 },
        { transform: 'translateX(0px) scale(1, 1)' },
      ],
      { duration: SQUASH_MS, easing: 'ease-in-out' }
    )
    squash.onfinish = onLanded
  }

  return () => {
    flight.cancel()
    squash?.cancel()
  }
}
