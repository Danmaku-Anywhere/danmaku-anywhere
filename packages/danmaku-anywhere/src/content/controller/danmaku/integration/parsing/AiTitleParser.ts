import type { MountConfigAiConfig } from '@/common/options/mountConfig/schema'
import { queryClient } from '@/common/queries/queryClient'
import { genAIQueryKeys } from '@/common/queries/queryKeys'
import { chromeRpcClient } from '@/common/rpcClient/background/client'
import { messageOf } from '@/content/controller/danmaku/integration/trace/messageOf'
import { readMediaText } from './parseMediaFields'
import type { ParseResult, RawMedia, TitleParser } from './TitleParser'

export class AiTitleParser implements TitleParser {
  readonly kind = 'ai'

  constructor(private readonly options: MountConfigAiConfig) {}

  async parse(raw: RawMedia): Promise<ParseResult> {
    if (raw.kind !== 'pageMeta') {
      return { success: false, error: 'AI reads page HTML only' }
    }
    try {
      const { data } = await queryClient.fetchQuery({
        queryKey: genAIQueryKeys.extractTitle(raw.html),
        queryFn: () =>
          chromeRpcClient.extractTitle(
            {
              text: raw.html,
              options: this.options,
            },
            { silent: true }
          ),
      })
      if (!data.isShow) {
        return { success: true, data: null }
      }
      const parsed = readMediaText({ title: { value: data.title, regex: [] } })
      return {
        success: true,
        data: {
          ...parsed,
          episode: data.episode ?? parsed.episode,
          source: 'ai',
          raw: { title: data.title },
        },
      }
    } catch (error) {
      return { success: false, error: messageOf(error) }
    }
  }
}
