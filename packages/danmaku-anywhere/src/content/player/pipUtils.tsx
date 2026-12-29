import { IS_DA_E2E } from '@/common/constants'
import shadowCss from '@/content/common/host/shadow.css?inline'

/** The copied rules lose the address of their sheet, which relative URLs need. */
function resolveUrls(css: string, base: string) {
  return css.replace(/url\("([^"\\]+)"\)/g, (match, url: string) => {
    const isRelative = !url.startsWith('#') && !URL.canParse(url)
    if (!isRelative || !URL.canParse(url, base)) {
      return match
    }
    return `url("${new URL(url, base).href}")`
  })
}

const copyStyles = (pipWindow: Window) => {
  // Copy all style sheets.
  const styleSheets = [...document.styleSheets]

  styleSheets.forEach((styleSheet) => {
    try {
      const cssRules = [...styleSheet.cssRules]
        .map((rule) => rule.cssText)
        .join('')
      const style = document.createElement('style')

      style.textContent = resolveUrls(
        cssRules,
        styleSheet.href ?? document.baseURI
      )
      pipWindow.document.head.appendChild(style)
    } catch {
      const link = document.createElement('link')

      link.rel = 'stylesheet'
      link.type = styleSheet.type
      link.media = styleSheet.media.toString()
      if (styleSheet.href) {
        link.href = styleSheet.href
      }
      pipWindow.document.head.appendChild(link)
    }
  })
}

// https://developer.chrome.com/docs/web-platform/document-picture-in-picture/
export const createPipWindow = async () => {
  const documentPictureInPicture = window.documentPictureInPicture

  if (!documentPictureInPicture) {
    throw new Error('Picture-in-Picture is not supported')
  }

  const pipWindow = await documentPictureInPicture.requestWindow()

  copyStyles(pipWindow)

  return pipWindow
}

/** The shadow root keeps the copied page styles off the player's overlay. */
export const createPipShadowRoot = (pipWindow: Window) => {
  const host = pipWindow.document.createElement('div')
  host.style.setProperty('position', 'absolute', 'important')
  host.style.setProperty('z-index', '2147483647', 'important')
  host.style.setProperty('left', '0', 'important')
  host.style.setProperty('top', '0', 'important')
  pipWindow.document.body.appendChild(host)

  // Open shadow only in e2e so Playwright selectors can pierce.
  const root = host.attachShadow({ mode: IS_DA_E2E ? 'open' : 'closed' })
  const style = pipWindow.document.createElement('style')
  style.textContent = shadowCss
  root.appendChild(style)
  return root
}

export const moveElement = (element: HTMLElement, root: Node) => {
  const placeholder = document.createComment('')
  element.before(placeholder)
  root.appendChild(element)

  return () => {
    // The page may have dropped the placeholder, and then replaceWith leaves
    // the element in the picture-in-picture document.
    document.adoptNode(element)
    placeholder.replaceWith(element)
  }
}
