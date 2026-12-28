import { beforeEach, describe, expect, it } from 'vitest'
import { moveElement } from './pipUtils'

let player: HTMLElement
let video: HTMLElement
let pipBody: HTMLElement

beforeEach(() => {
  player = document.createElement('div')
  video = document.createElement('video')
  player.append(
    document.createElement('img'),
    video,
    document.createElement('nav')
  )
  document.body.replaceChildren(player)
  pipBody = document.implementation.createHTMLDocument().body
})

function childNames() {
  return Array.from(player.childNodes, (node) => node.nodeName)
}

describe('moveElement', () => {
  it('puts a video back in front of the control bar that follows it', () => {
    const restore = moveElement(video, pipBody)
    expect(video.parentNode).toBe(pipBody)

    restore()

    expect(childNames()).toEqual(['IMG', 'VIDEO', 'NAV'])
  })

  it('keeps the place when siblings come and go meanwhile', () => {
    const restore = moveElement(video, pipBody)
    player.querySelector('img')?.remove()
    player.querySelector('nav')?.remove()
    player.prepend(document.createElement('header'))
    player.append(document.createElement('footer'))

    restore()

    expect(childNames()).toEqual(['HEADER', 'VIDEO', 'FOOTER'])
  })

  it('goes back into an old parent that has left the page', () => {
    const restore = moveElement(video, pipBody)
    player.remove()

    restore()

    expect(childNames()).toEqual(['IMG', 'VIDEO', 'NAV'])
    expect(document.querySelector('video')).toBeNull()
  })

  it('does not add the old video to a player the page has rebuilt', () => {
    const restore = moveElement(video, pipBody)
    const rebuilt = document.createElement('video')
    player.replaceChildren(rebuilt, document.createElement('nav'))

    restore()

    expect(childNames()).toEqual(['VIDEO', 'NAV'])
    expect(player.firstChild).toBe(rebuilt)
    expect(video.isConnected).toBe(false)
    expect(video.ownerDocument).toBe(document)
  })

  it('returns to a shadow root', () => {
    const root = player.attachShadow({ mode: 'open' })
    root.append(video, document.createElement('nav'))
    const restore = moveElement(video, pipBody)

    restore()

    expect(root.firstChild).toBe(video)
  })
})
