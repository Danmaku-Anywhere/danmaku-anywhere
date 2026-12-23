import { parseMediaFields } from './parseMediaFields'
import type { ParseResult, RawMedia, TitleParser } from './TitleParser'

export class RulesTitleParser implements TitleParser {
  readonly kind = 'rules'

  async parse(raw: RawMedia): Promise<ParseResult> {
    if (raw.kind !== 'fields') {
      return { success: false, error: 'Rules cannot read page HTML' }
    }
    return parseMediaFields(raw)
  }
}
