import type { Season } from '@danmaku-anywhere/danmaku-model'
import { Search } from '@mui/icons-material'
import {
  Chip,
  InputAdornment,
  Stack,
  type SxProps,
  TextField,
  type Theme,
  Typography,
} from '@mui/material'
import { useTranslation } from 'react-i18next'
import { useSeasonHasNoEpisodes } from '@/common/danmaku/queries/useSearchEpisode'

interface EpisodeFilterHeaderProps {
  season: Season
  filter: string
  onFilterChange: (filter: string) => void
  sx?: SxProps<Theme>
}

export function EpisodeFilterHeader({
  season,
  filter,
  onFilterChange,
  sx,
}: EpisodeFilterHeaderProps) {
  const { t } = useTranslation()
  const noEpisodes = useSeasonHasNoEpisodes(season.id)

  if (noEpisodes) {
    return null
  }

  const episodes = 'episodes' in season ? season.episodes : undefined
  const episodeCount = Array.isArray(episodes) ? episodes.length : undefined
  const countChip =
    typeof episodeCount === 'number' ? (
      <InputAdornment position="end">
        <Chip
          label={episodeCount}
          size="small"
          sx={{ height: 18, fontSize: 10 }}
        />
      </InputAdornment>
    ) : undefined

  return (
    <Stack spacing={0.75} sx={sx}>
      <TextField
        value={filter}
        onChange={(e) => onFilterChange(e.target.value)}
        placeholder={t('searchPage.filterEpisodes', 'Filter episodes…')}
        slotProps={{
          input: {
            startAdornment: (
              <InputAdornment position="start" sx={{ mr: 0.5 }}>
                <Search sx={{ fontSize: 14, color: 'text.secondary' }} />
              </InputAdornment>
            ),
            endAdornment: countChip,
          },
        }}
      />
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {t(
          'searchPage.episodesHint',
          'Tap an episode to download. Downloaded ones show in your library.'
        )}
      </Typography>
    </Stack>
  )
}
