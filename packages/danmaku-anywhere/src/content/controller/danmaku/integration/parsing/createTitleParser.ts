import {
  DEFAULT_MOUNT_CONFIG_AI_CONFIG,
  type MountConfig,
} from '@/common/options/mountConfig/schema'
import { AiTitleParser } from './AiTitleParser'
import { RulesTitleParser } from './RulesTitleParser'
import type { TitleParser } from './TitleParser'

export function createTitleParser(config: MountConfig): TitleParser {
  if (config.mode === 'ai') {
    return new AiTitleParser(config.ai ?? DEFAULT_MOUNT_CONFIG_AI_CONFIG)
  }
  return new RulesTitleParser()
}
