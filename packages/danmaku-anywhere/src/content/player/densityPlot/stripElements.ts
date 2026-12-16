const SVG_NS = 'http://www.w3.org/2000/svg'

export function svgEl<K extends keyof SVGElementTagNameMap>(
  tag: K,
  className?: string
): SVGElementTagNameMap[K] {
  const el = document.createElementNS(SVG_NS, tag)
  if (className) {
    el.setAttribute('class', className)
  }
  return el
}

export function textButton(className: string, testId: string, label: string) {
  const button = document.createElement('button')
  button.type = 'button'
  button.className = className
  button.setAttribute('data-testid', testId)
  button.textContent = label
  return button
}

function icon(className: string, paths: string[]) {
  const svg = svgEl('svg', className)
  svg.setAttribute('viewBox', '0 0 16 16')
  svg.setAttribute('aria-hidden', 'true')
  for (const d of paths) {
    const path = svgEl('path')
    path.setAttribute('d', d)
    svg.append(path)
  }
  return svg
}

export function zoomIcon(plus: boolean) {
  const lens = 'M7 2.5a4.5 4.5 0 1 1 0 9a4.5 4.5 0 1 1 0-9'
  const sign = plus ? 'M5 7h4M7 5v4' : 'M5 7h4'
  return icon('da-alignment-strip-zoom-icon', [lens, 'M10.5 10.5L14 14', sign])
}

export function resetIcon() {
  return icon('da-alignment-strip-reset-icon', [
    'M3.5 8a4.5 4.5 0 1 0 1.3-3.2',
    'M4.5 2.5v2.6h2.6',
  ])
}
