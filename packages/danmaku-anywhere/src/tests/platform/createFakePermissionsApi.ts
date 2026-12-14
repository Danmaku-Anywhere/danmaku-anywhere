import type { PermissionsApi } from '@/common/platform/PermissionsApi'

const MATCH_PATTERN =
  /^(?:\*|https?|wss?|ftp|urn):\/\/(?:\*|(?:\*\.)?[^/*:]+)(?::\d+)?\/.*$|^file:\/\/\/.*$/

// Chrome rejects an origin that is not a valid match pattern, which the mount
// config form relies on to validate what the user typed.
export function createFakePermissionsApi(): PermissionsApi {
  return {
    contains: async ({ origins = [] }) => {
      for (const origin of origins) {
        if (origin !== '<all_urls>' && !MATCH_PATTERN.test(origin)) {
          throw new Error(`Invalid value for origin pattern ${origin}`)
        }
      }
      return true
    },
  }
}
