import type { Show } from '../catalog'

interface PosterProps {
  show: Show
  shape: 'portrait' | 'landscape'
}

export function Poster({ show, shape }: PosterProps) {
  const { sky, sun, ground } = show.colors
  if (shape === 'landscape') {
    return (
      <svg className="ms-art" viewBox="0 0 320 180" aria-hidden="true">
        <rect width="320" height="180" fill={sky} />
        <circle cx="236" cy="58" r="26" fill={sun} />
        <rect y="118" width="320" height="62" fill={ground} />
      </svg>
    )
  }
  return (
    <svg className="ms-art" viewBox="0 0 120 180" aria-hidden="true">
      <rect width="120" height="180" fill={sky} />
      <circle cx="78" cy="62" r="22" fill={sun} />
      <rect y="112" width="120" height="68" fill={ground} />
      <rect x="12" y="150" width="56" height="4" fill={sun} />
      <rect x="12" y="160" width="36" height="4" fill={sun} opacity="0.6" />
    </svg>
  )
}
