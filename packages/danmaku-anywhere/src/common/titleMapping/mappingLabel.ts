import { i18n } from '@/common/localization/i18n'
import type { TitleMapping } from './TitleMapping'

export function mappingLabel(mapping: TitleMapping) {
  const { season } = mapping.identity
  if (season === null) {
    return mapping.displayTitle
  }
  if (season.kind === 'named') {
    return `${mapping.displayTitle} ${season.label}`
  }
  const numbered = i18n.t('anime.numericSeason', 'Season {{season}}', {
    season: season.n,
  })
  return `${mapping.displayTitle} ${numbered}`
}
