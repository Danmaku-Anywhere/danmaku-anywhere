import { toIdentity } from '@danmaku-anywhere/media-title'
import { describe, expect, it, vi } from 'vitest'
import { backgroundContainerModule } from '@/background/ioc'
import { DanmakuService } from '@/background/services/persistence/DanmakuService'
import type { MatchEpisodeInput } from '@/common/anime/dto'
import { LoggerSymbol } from '@/common/Logger'
import { ExtensionOptionsService } from '@/common/options/extensionOptions/service'
import { NamingRuleService } from '@/common/options/localMatchingRule/service'
import { createTestContainer } from '@/tests/createTestContainer'
import { silentLogger } from '@/tests/silentLogger'
import { LocalMatchingStrategy } from './LocalMatchingStrategy'

/**
 * A naming rule whose title reads as the page's show and season matches even
 * when it is spelled differently, but never a rule for another season, and
 * never when two rules read the same.
 */

function build(ruleTitles: string[]) {
  const getCustomByTitle = vi.fn(async (path: string) => ({ title: path }))
  const strategy = createTestContainer(
    [backgroundContainerModule],
    [
      {
        identifier: ExtensionOptionsService,
        value: { get: async () => ({ matchLocalDanmaku: true }) },
      },
      {
        identifier: NamingRuleService,
        value: {
          get: async () => ({
            rules: ruleTitles.map((title) => ({
              title,
              folderPath: title,
              pattern: '{episode}.xml',
            })),
          }),
        },
      },
      {
        identifier: DanmakuService,
        value: { getCustomByTitle, matchLocalByTitle: async () => undefined },
      },
      { identifier: LoggerSymbol, value: silentLogger },
    ]
  ).get(LocalMatchingStrategy)
  return { strategy, getCustomByTitle }
}

function input(title: string, season?: number): MatchEpisodeInput {
  return {
    identity: toIdentity({
      title,
      season: season === undefined ? undefined : { kind: 'number', n: season },
    }),
    title,
    episodeNumber: 3,
  }
}

describe('LocalMatchingStrategy naming rules', () => {
  it('matches a rule spelled differently for the same show and season', async () => {
    const { strategy, getCustomByTitle } = build(['My.Show Season 2'])

    const result = await strategy.match(input('my show', 2), undefined)

    expect(result?.status).toBe('success')
    expect(getCustomByTitle).toHaveBeenCalledWith('My.Show Season 2/3.xml')
  })

  it('ignores a rule for another season of the show', async () => {
    const { strategy } = build(['My Show S3'])

    expect(await strategy.match(input('My Show', 2), undefined)).toBeNull()
  })

  it('ignores two rules that read the same', async () => {
    const { strategy } = build(['My Show S2', 'my.show 第二季'])

    expect(await strategy.match(input('Show', 2), undefined)).toBeNull()
    expect(await strategy.match(input('My Show', 2), undefined)).toBeNull()
  })
})
