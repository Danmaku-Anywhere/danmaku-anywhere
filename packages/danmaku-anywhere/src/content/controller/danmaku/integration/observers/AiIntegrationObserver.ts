import { Logger } from '@/common/Logger'
import {
  DEFAULT_MOUNT_CONFIG_AI_CONFIG,
  type MountConfig,
} from '@/common/options/mountConfig/schema'
import { queryClient } from '@/common/queries/queryClient'
import { genAIQueryKeys } from '@/common/queries/queryKeys'
import { chromeRpcClient } from '@/common/rpcClient/background/client'
import { sleep } from '@/common/utils/utils'
import { MediaInfo } from '@/content/controller/danmaku/integration/models/MediaInfo'
import { MediaObserver } from '@/content/controller/danmaku/integration/observers/MediaObserver'

const truncateString = (value: string, maxLength: number) => {
  if (value.length > maxLength) {
    return value.substring(0, maxLength) + '...'
  }
  return value
}

// The page text is cut at 4000 characters, so long attributes would crowd out
// the headings.
const truncateAttributes = (element: Element) => {
  for (const { name, value } of Array.from(element.attributes)) {
    if (name === 'href' || name === 'src' || name === 'class') {
      element.setAttribute(name, truncateString(value, 20))
    } else if (name.startsWith('data-')) {
      element.setAttribute(name, truncateString(value, 5))
    }
  }
}

const getHtmlByTag = (tag: string) => {
  return Array.from(document.querySelectorAll(tag), (node) => {
    const clone = node.cloneNode(true) as Element
    truncateAttributes(clone)
    clone.querySelectorAll('*').forEach(truncateAttributes)
    return clone.outerHTML
  })
}

const getPageMeta = () => {
  const tags = ['meta', 'title', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6']

  const html = tags.flatMap(getHtmlByTag).join('')
  return truncateString(html, 4000)
}

export class AiIntegrationObserver extends MediaObserver {
  public override readonly name = 'AiIntegrationObserver'

  private logger = Logger.sub('[AiIntegrationObserver]')

  constructor(private readonly config: MountConfig | null) {
    super()
  }

  private async setupAi(signal: AbortSignal) {
    // Some pages take a while to load the title, so wait a bit before checking
    await sleep(2000)

    if (signal.aborted) {
      this.logger.debug('Aborted AI handling')
      return
    }

    const pageMeta = getPageMeta()
    this.logger.debug('Extracting title from', {
      pageMeta,
    })
    this.emit('parsingChange', true)
    try {
      const { data } = await queryClient.fetchQuery({
        queryKey: genAIQueryKeys.extractTitle(pageMeta),
        queryFn: () =>
          chromeRpcClient.extractTitle({
            text: pageMeta,
            options: this.config?.ai ?? DEFAULT_MOUNT_CONFIG_AI_CONFIG,
          }),
      })

      if (signal.aborted) {
        this.logger.debug('Aborted AI handling')
        return
      }

      this.logger.debug('Matched result:', {
        result: data,
      })

      if (!data.isShow) {
        return
      }

      const mediaInfo = new MediaInfo({
        title: data.title,
        episode: data.episode,
      })
      this.updateMediaInfo(mediaInfo)
    } catch (err) {
      if (signal.aborted) {
        this.logger.debug('Aborted AI handling after an error:', err)
        return
      }
      if (err instanceof Error) {
        this.emit('error', err)
      }
      this.logger.debug('Error while extracting title:', err)
    } finally {
      if (!signal.aborted) {
        this.emit('parsingChange', false)
      }
    }
  }

  setup() {
    // noop
  }

  run() {
    this.logger.debug('Running observer')
    this.reset()
    void this.setupAi(this.startRun())
  }

  override destroy() {
    this.reset()
    super.destroy()
  }

  reset() {
    this.logger.debug('Resetting observer')
    this.stopRun()
  }
}
