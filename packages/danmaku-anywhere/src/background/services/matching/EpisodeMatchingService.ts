import { inject, injectable } from 'inversify'
import type { MatchEpisodeInput, MatchEpisodeResult } from '@/common/anime/dto'
import { SourceMatchingService } from './SourceMatchingService'
import { LocalMatchingStrategy } from './strategies/LocalMatchingStrategy'

interface RunningMatch {
  key: string
  controller: AbortController
  result: Promise<MatchEpisodeResult>
}

function keyOf(input: MatchEpisodeInput): string {
  return JSON.stringify([
    input.mapKey,
    input.title,
    input.episodeNumber,
    input.seasonId,
  ])
}

@injectable('Singleton')
export class EpisodeMatchingService {
  private readonly running = new Map<number, RunningMatch>()

  constructor(
    @inject(LocalMatchingStrategy) private localStrategy: LocalMatchingStrategy,
    @inject(SourceMatchingService) private sourceMatching: SourceMatchingService
  ) {}

  /**
   * A tab has at most one match running: asking again for the same episode
   * joins it, and moving on to another stops it before its next source.
   */
  async findMatchingEpisodes(
    input: MatchEpisodeInput,
    tabId?: number
  ): Promise<MatchEpisodeResult> {
    if (tabId === undefined) {
      return this.match(input, new AbortController().signal)
    }
    const key = keyOf(input)
    const current = this.running.get(tabId)
    if (current?.key === key) {
      return current.result
    }
    current?.controller.abort()

    const controller = new AbortController()
    const started: RunningMatch = {
      key,
      controller,
      result: this.match(input, controller.signal).finally(() => {
        if (this.running.get(tabId) === started) {
          this.running.delete(tabId)
        }
      }),
    }
    this.running.set(tabId, started)
    return started.result
  }

  private async match(
    input: MatchEpisodeInput,
    signal: AbortSignal
  ): Promise<MatchEpisodeResult> {
    const local = await this.localStrategy.match(input)
    if (local) {
      return local
    }
    const { episodeNumber } = input
    if (episodeNumber === undefined) {
      return {
        status: 'notFound',
        data: null,
        cause: 'Episode number is undefined',
      }
    }
    return this.sourceMatching.match({ ...input, episodeNumber }, signal)
  }
}
