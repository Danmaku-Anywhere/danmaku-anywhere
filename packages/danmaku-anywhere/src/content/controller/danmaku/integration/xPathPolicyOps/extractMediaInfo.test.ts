import { describe, expect, it } from 'vitest'
import type { IntegrationPolicy } from '@/common/options/integrationPolicyStore/schema'
import { extractMediaInfo } from './extractMediaInfo'

/**
 * Media info built from matched page elements keeps the show title bare,
 * carries the season as written as its own decorator, and reads the season
 * into the identity the title mappings are keyed by. A page that names no
 * episode has none.
 */

function mockElement(text: string | undefined): Node | null {
  if (text === undefined) {
    return null
  }
  return { textContent: text } as Node
}

function createMediaElements({
  title,
  season,
  episode,
  episodeTitle,
}: {
  title: string
  season?: string
  episode?: string
  episodeTitle?: string
}): {
  title: Node
  season: Node | null
  episode: Node | null
  episodeTitle: Node | null
} {
  return {
    title: mockElement(title) as Node,
    season: mockElement(season),
    episode: mockElement(episode),
    episodeTitle: mockElement(episodeTitle),
  }
}

function mockPolicy(
  overrides: Partial<IntegrationPolicy> = {}
): IntegrationPolicy {
  return {
    version: 3,
    options: {},
    title: { regex: [], selector: [] },
    season: { regex: [], selector: [] },
    episode: { regex: [], selector: [] },
    episodeTitle: { regex: [], selector: [] },
    ...overrides,
  }
}

function identity(title: string, season?: number) {
  return {
    title,
    season: season === undefined ? null : { kind: 'number', n: season },
    part: null,
    installment: null,
  }
}

function extract(elements: ReturnType<typeof createMediaElements>) {
  const result = extractMediaInfo(elements, mockPolicy())
  if (!result.success) {
    throw new Error(result.error)
  }
  return result.mediaInfo
}

describe('extractMediaInfo', () => {
  it('keeps a separate season out of the title', () => {
    const mediaInfo = extract(
      createMediaElements({ title: 'My Show', season: 'S2', episode: 'E5' })
    )

    expect(mediaInfo.title).toBe('My Show')
    expect(mediaInfo.seasonDecorator).toBe('S2')
    expect(mediaInfo.episode).toBe(5)
    expect(mediaInfo.identity).toEqual(identity('my show', 2))
  })

  it('strips a season that is already in the title', () => {
    const mediaInfo = extract(
      createMediaElements({ title: 'My Show S2', season: 'S2' })
    )

    expect(mediaInfo.title).toBe('My Show')
    expect(mediaInfo.seasonDecorator).toBe('S2')
    expect(mediaInfo.identity).toEqual(identity('my show', 2))
  })

  it('handles a Chinese season', () => {
    const mediaInfo = extract(
      createMediaElements({ title: '我的动画', season: '第二季' })
    )

    expect(mediaInfo.title).toBe('我的动画')
    expect(mediaInfo.seasonDecorator).toBe('第二季')
    expect(mediaInfo.identity).toEqual(identity('我的动画', 2))
  })

  it('leaves the decorator unset for a show without a season', () => {
    const mediaInfo = extract(
      createMediaElements({ title: 'Show', episode: 'Episode 12' })
    )

    expect(mediaInfo.title).toBe('Show')
    expect(mediaInfo.seasonDecorator).toBe(undefined)
    expect(mediaInfo.episode).toBe(12)
    expect(mediaInfo.identity).toEqual(identity('show'))
  })

  it('reads the title, season and episode out of a release file name', () => {
    const mediaInfo = extract(
      createMediaElements({
        title:
          'Slow.Horses.S05E02.Incommunicado.1080p.ATVP.WEB-DL.DDP5.1.H.264-NTb.mkv',
      })
    )

    expect(mediaInfo.title).toBe('Slow Horses')
    expect(mediaInfo.seasonDecorator).toBe('S05')
    expect(mediaInfo.episode).toBe(2)
    expect(mediaInfo.identity).toEqual(identity('slow horses', 5))
  })

  it.each([
    [
      'Die.Hard.2.1990.1080p.BluRay.REMUX.mkv',
      identity('die hard 2'),
      undefined,
    ],
    ['Firefly.1x05.Safe.mkv', identity('firefly', 1), 5],
    ['Blade.Runner.2049.1080p.mkv', identity('blade runner 2049'), undefined],
    ['[Group] Show [2021] [1080p].mp4', identity('show'), undefined],
    ['[Group] Overlord S4 - 02 [1080p].mkv', identity('overlord', 4), 2],
    ['[Group] 葬送的芙莉莲 第05话 [1080p].mp4', identity('葬送的芙莉莲'), 5],
    ['某剧 第二季 第十二集', identity('某剧', 2), 12],
    ['Breaking Bad S05E14 Ozymandias', identity('breaking bad', 5), 14],
  ])('reads %s as %o, episode %s', (title, expected, episode) => {
    const mediaInfo = extract(createMediaElements({ title }))

    expect(mediaInfo.identity).toEqual(expected)
    expect(mediaInfo.episode).toBe(episode)
  })

  it('keeps the release year apart from the identity', () => {
    const mediaInfo = extract(
      createMediaElements({ title: 'Die.Hard.2.1990.1080p.BluRay.REMUX.mkv' })
    )

    expect(mediaInfo.year).toBe(1990)
  })
})
