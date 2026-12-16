import type { Season } from '@danmaku-anywhere/media-title'
import type { IntegrationPolicy } from '@/common/options/integrationPolicyStore/schema'
import type { SightingRaw } from '@/common/titleMapping/TitleMapping'

export interface RawMediaFields {
  kind: 'fields'
  title: string
  season?: string
  episode?: string
  episodeTitle?: string
  // Carries the user's regexes and named capture groups to the parser
  policy: IntegrationPolicy
}

export type RawMedia =
  | RawMediaFields
  // The truncated meta and heading HTML that the AI parser reads
  | { kind: 'pageMeta'; html: string }

export type ParserKind = 'rules' | 'ai'

export interface ParsedMedia {
  title: string
  originalTitle?: string
  season?: Season
  // As written on the page, such as "S2" or "第二季"
  seasonText?: string
  episode?: number
  episodeTitle?: string
  year?: number
  source: ParserKind
  // What the page showed, kept with a saved mapping as a sighting
  raw: SightingRaw
}

// Data is null when the page is not a show, which is not an error
export type ParseResult =
  | { success: true; data: ParsedMedia | null }
  | { success: false; error: string }

export interface TitleParser {
  readonly kind: ParserKind
  parse(raw: RawMedia, signal: AbortSignal): Promise<ParseResult>
}
