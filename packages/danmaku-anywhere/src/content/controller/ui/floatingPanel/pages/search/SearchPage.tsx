import type { Season, SeasonInsert } from '@danmaku-anywhere/danmaku-model'
import { Box, Typography } from '@mui/material'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useUpsertSeason } from '@/common/anime/queries/useUpsertSeason'
import { Center } from '@/common/components/Center'
import { SearchPageCore } from '@/common/components/SearchPageCore/SearchPageCore'
import { useProviderConfig } from '@/common/options/providerConfig/useProviderConfig'
import { useTitleMappings } from '@/common/titleMapping/queries/useTitleMappings'
import { TitleMapping } from '@/common/titleMapping/TitleMapping'
import { useLoadDanmaku } from '@/content/controller/common/hooks/useLoadDanmaku'
import { usePopup } from '@/content/controller/store/popupStore'
import { useStore } from '@/content/controller/store/store'
import { SeasonDetailsPage } from '@/content/controller/ui/floatingPanel/pages/search/SeasonDetailsPage'
import { useShowAddSeasonMapDialog } from './AddSeasonMapDialog'

// A different show on the page starts the search over, closing a season
// opened for the previous one.
export function SearchPage() {
  const showKey = useStore((state) => state.integration.mediaInfo?.getKey())
  return <SearchPageContent key={showKey} />
}

function SearchPageContent(): React.ReactElement | null {
  const { t } = useTranslation()
  const { searchTitle, setSearchTitle, highlighterPortal, searchFocusToken } =
    usePopup()
  const { mediaInfo } = useStore.use.integration()
  const { enabledProviders } = useProviderConfig()
  const { mountChosen } = useLoadDanmaku()
  const { data: mappings } = useTitleMappings()
  const upsertSeason = useUpsertSeason()

  const [selectedSeason, setSelectedSeason] = useState<Season | undefined>()
  const [providerId, setProviderId] = useState<string>()

  const showAddSeasonMapDialog = useShowAddSeasonMapDialog()

  const handleSeasonClick = (season: Season | SeasonInsert) => {
    upsertSeason.mutate(season, {
      onSuccess: (persisted) => {
        if (
          mediaInfo &&
          !TitleMapping.hasMapping(
            mappings,
            mediaInfo.getKey(),
            persisted.providerConfigId,
            persisted.id
          )
        ) {
          showAddSeasonMapDialog({
            season: persisted,
            media: mediaInfo,
            onProceed: (s) => {
              setSelectedSeason(s)
            },
          })
        } else {
          setSelectedSeason(persisted)
        }
      },
    })
  }

  if (!enabledProviders.length) {
    return (
      <Box
        sx={{
          flexGrow: 1,
        }}
      >
        <Center>
          <Typography>
            {t(
              'searchPage.error.noProviders',
              'No danmaku sources enabled. Enable one on the Sources page.'
            )}
          </Typography>
        </Center>
      </Box>
    )
  }

  if (selectedSeason) {
    return (
      <SeasonDetailsPage
        season={selectedSeason}
        onGoBack={() => {
          setSelectedSeason(undefined)
        }}
      />
    )
  }

  return (
    <SearchPageCore
      searchTerm={searchTitle}
      onSearchTermChange={setSearchTitle}
      providerId={providerId}
      onProviderIdChange={setProviderId}
      onSeasonClick={handleSeasonClick}
      onImportSuccess={(episode) => mountChosen([episode])}
      dragOverlayPortal={highlighterPortal}
      focusToken={searchFocusToken}
    />
  )
}
