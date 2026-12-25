import { inject, injectable } from 'inversify'
import { type ILogger, LoggerSymbol } from '@/common/Logger'
import { resolveChineseTitle } from './resolveChineseTitle'

const LATIN_LETTER = /\p{Script=Latin}/u
const NON_LATIN_LETTER = /(?!\p{Script=Latin})\p{L}/u

export function isLatinTitle(title: string) {
  return LATIN_LETTER.test(title) && !NON_LATIN_LETTER.test(title)
}

@injectable('Singleton')
export class ChineseTitleService {
  private logger: ILogger

  constructor(@inject(LoggerSymbol) logger: ILogger) {
    this.logger = logger.sub('[ChineseTitleService]')
  }

  // Stands in for the backend endpoint: with VITE_TMDB_TOKEN set in a local
  // .env the extension asks TMDB itself, so the flow can be tried before the
  // Worker exists. A shipped build has no token and never looks anything up.
  async lookup(title: string): Promise<string | null> {
    const token = import.meta.env.VITE_TMDB_TOKEN
    if (!token) {
      return null
    }

    const result = await resolveChineseTitle(title, token)
    if (!result.success) {
      this.logger.warn('Chinese title lookup failed', result.error)
      return null
    }
    this.logger.debug('Chinese title lookup', { title, result: result.data })
    return result.data?.title ?? null
  }
}
