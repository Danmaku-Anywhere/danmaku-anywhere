import type { ReactNode } from 'react'
import type { PosterScene, Show } from '../catalog'
import { covers } from '../covers'
import { useSettings } from '../SettingsProvider'

type Colors = Show['colors']

const WAVE = 'q20 -14 40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 V320 H0Z'

function Hills({ sun, ground }: Colors) {
  return (
    <>
      <circle cx="200" cy="132" r="54" fill={sun} opacity="0.28" />
      <circle cx="200" cy="132" r="34" fill={sun} />
      <path
        d="M0 212 Q80 164 160 198 T320 180 V320 H0Z"
        fill={ground}
        opacity="0.45"
      />
      <path d="M0 240 Q90 202 180 232 T320 220 V320 H0Z" fill={ground} />
      <path
        d="M128 320 Q176 282 150 258 Q134 242 170 229"
        fill="none"
        stroke={sun}
        strokeWidth="5"
        strokeLinecap="round"
        opacity="0.75"
      />
    </>
  )
}

function Rays({ sun, ground }: Colors) {
  const rays = [-75, -45, -15, 15, 45, 75]
  return (
    <>
      {rays.map((angle) => (
        <path
          key={angle}
          d="M160 212 L140 -90 L180 -90Z"
          fill={sun}
          opacity="0.24"
          transform={`rotate(${angle} 160 212)`}
        />
      ))}
      <circle cx="160" cy="212" r="56" fill={sun} />
      <rect y="212" width="320" height="108" fill={ground} />
      {[92, 120, 148, 176, 204, 232].map((x, index) => (
        <circle
          key={x}
          cx={x}
          cy={232 - index}
          r={8 - index}
          fill={sun}
          opacity={1 - index * 0.13}
        />
      ))}
    </>
  )
}

function City({ sun, ground }: Colors) {
  const back = [
    [16, 178, 44],
    [104, 152, 40],
    [186, 170, 36],
    [262, 160, 50],
  ]
  const front = [
    [52, 196, 40],
    [92, 132, 46],
    [138, 186, 32],
    [170, 150, 42],
    [212, 176, 34],
    [246, 204, 40],
  ]
  const windows = [
    [102, 146],
    [120, 146],
    [102, 168],
    [180, 164],
    [198, 164],
    [198, 186],
    [62, 210],
    [222, 190],
  ]
  return (
    <>
      <circle cx="226" cy="112" r="30" fill={sun} />
      <circle cx="238" cy="104" r="26" fill={sun} opacity="0.35" />
      {back.map(([x, y, width]) => (
        <rect
          key={x}
          x={x}
          y={y}
          width={width}
          height="150"
          fill={ground}
          opacity="0.45"
        />
      ))}
      {front.map(([x, y, width]) => (
        <rect key={x} x={x} y={y} width={width} height="130" fill={ground} />
      ))}
      {windows.map(([x, y]) => (
        <rect
          key={`${x}-${y}`}
          x={x}
          y={y}
          width="8"
          height="10"
          fill={sun}
          opacity="0.9"
        />
      ))}
      <rect y="252" width="320" height="68" fill="#000" opacity="0.28" />
    </>
  )
}

function Rings({ sun, ground }: Colors) {
  return (
    <>
      {[118, 92, 66].map((radius, index) => (
        <circle
          key={radius}
          cx="160"
          cy="150"
          r={radius}
          fill="none"
          stroke={sun}
          strokeWidth="10"
          opacity={0.35 + index * 0.2}
        />
      ))}
      <circle cx="160" cy="150" r="40" fill={sun} />
      <circle cx="160" cy="150" r="8" fill={ground} />
      <path d="M0 238 Q160 196 320 238 V320 H0Z" fill={ground} />
      <path
        d="M104 268 Q160 292 216 268"
        fill="none"
        stroke={sun}
        strokeWidth="5"
        strokeLinecap="round"
        opacity="0.6"
      />
    </>
  )
}

function Peaks({ sun, ground }: Colors) {
  const stars = [
    [70, 96],
    [128, 84],
    [186, 104],
    [248, 90],
    [96, 136],
    [226, 140],
    [280, 124],
  ]
  return (
    <>
      {stars.map(([x, y]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r="2.2" fill={sun} />
      ))}
      <circle cx="112" cy="124" r="20" fill={sun} />
      <path
        d="M0 252 L92 150 L150 214 L228 118 L320 236 V320 H0Z"
        fill={ground}
        opacity="0.55"
      />
      <path d="M228 118 L208 143 L224 138 L234 148 L250 145Z" fill={sun} />
      <path d="M92 150 L77 167 L90 163 L100 171 L108 168Z" fill={sun} />
      <path
        d="M0 272 L70 214 L138 262 L210 204 L320 266 V320 H0Z"
        fill={ground}
      />
    </>
  )
}

function Beam({ sun, ground }: Colors) {
  const stars = [
    [72, 90],
    [250, 100],
    [100, 150],
    [232, 170],
    [270, 140],
  ]
  return (
    <>
      {stars.map(([x, y]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r="2.4" fill={ground} />
      ))}
      <path d="M142 116 L178 116 L244 262 L76 262Z" fill={sun} opacity="0.3" />
      <ellipse cx="160" cy="98" rx="22" ry="18" fill={ground} />
      <ellipse cx="160" cy="110" rx="52" ry="13" fill={sun} />
      <path d="M0 262 Q160 214 320 262 V320 H0Z" fill={ground} />
    </>
  )
}

function Waves({ sun, ground }: Colors) {
  return (
    <>
      <circle cx="160" cy="146" r="62" fill={sun} opacity="0.3" />
      <circle cx="160" cy="146" r="44" fill={sun} />
      <path d={`M-20 204 ${WAVE}`} fill={ground} opacity="0.4" />
      <path d={`M0 224 ${WAVE}`} fill={ground} opacity="0.7" />
      <path d={`M-20 246 ${WAVE}`} fill={ground} />
    </>
  )
}

function Porthole({ sky, sun, ground }: Colors) {
  return (
    <>
      <g transform="rotate(-24 160 160)">
        {[20, 76, 132, 188, 244, 300].map((y, index) => (
          <rect
            key={y}
            x="-120"
            y={y}
            width="560"
            height="22"
            fill={sun}
            opacity={index % 2 === 0 ? 0.55 : 0.25}
          />
        ))}
      </g>
      <circle cx="160" cy="158" r="74" fill={ground} />
      <circle cx="160" cy="158" r="58" fill={sky} />
      <path d="M102 164 q29 -18 58 0 t58 0 A58 58 0 0 1 102 164Z" fill={sun} />
      <circle cx="184" cy="134" r="7" fill={ground} opacity="0.7" />
      <circle cx="140" cy="142" r="4" fill={ground} opacity="0.5" />
    </>
  )
}

const SCENES: Record<PosterScene, (colors: Colors) => ReactNode> = {
  hills: Hills,
  rays: Rays,
  city: City,
  rings: Rings,
  peaks: Peaks,
  beam: Beam,
  waves: Waves,
  porthole: Porthole,
}

interface PosterProps {
  show: Show
  shape: 'portrait' | 'landscape'
}

// Scenes are drawn on a square and cropped to either shape, so what matters
// sits in the middle: x 55 to 265 survives the portrait crop, y 70 to 250 the
// landscape one.
function PosterArt({ show }: { show: Show }) {
  const cover = covers[show.id]
  if (cover) {
    return <img className="ms-art ms-cover" src={cover} alt="" loading="lazy" />
  }
  const Scene = SCENES[show.poster]
  return (
    <svg
      className="ms-art"
      viewBox="0 0 320 320"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <rect width="320" height="320" fill={show.colors.sky} />
      <Scene {...show.colors} />
    </svg>
  )
}

export function Poster({ show, shape }: PosterProps) {
  const { lang } = useSettings()
  return (
    <span className={`ms-poster ms-poster-${shape}`}>
      <PosterArt show={show} />
      {shape === 'portrait' && (
        <span className="ms-poster-title" aria-hidden="true">
          {show.title[lang]}
        </span>
      )}
    </span>
  )
}
