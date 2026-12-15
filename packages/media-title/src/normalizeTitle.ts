const WORD_SEPARATORS = /[\s._]+/g
const EDGE_SEPARATORS = /^[\s.\-_:：·・•]+|[\s.\-_:：·・•]+$/g

/**
 * The form of a title used in identity keys. It folds width and case and
 * turns release-name dots and underscores into spaces, but keeps every other
 * mark, so "K-ON!" and "K-ON!!" stay different shows. Traditional and
 * Simplified Chinese are not converted.
 */
export function normalizeTitle(title: string): string {
  return title
    .normalize('NFKC')
    .toLowerCase()
    .replace(WORD_SEPARATORS, ' ')
    .replace(EDGE_SEPARATORS, '')
}
