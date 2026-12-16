import type { Season } from '@danmaku-anywhere/danmaku-model'
import { useTranslation } from 'react-i18next'
import { useDialog } from '@/common/components/Dialog/dialogStore'
import type { MediaInfo } from '@/content/controller/danmaku/integration/models/MediaInfo'
import { useAddSeasonMap } from '@/content/controller/ui/floatingPanel/pages/search/useAddSeasonMap'

interface AddSeasonMapDialogProps {
  onProceed: (season: Season) => void
  season: Season
  media: MediaInfo
}

export const useShowAddSeasonMapDialog = () => {
  const { t } = useTranslation()
  const dialog = useDialog()
  const addSeasonMapMutation = useAddSeasonMap()

  return ({ onProceed, season, media }: AddSeasonMapDialogProps) => {
    dialog.open({
      title: t('searchPage.titleMapping', 'Map Title'),
      content: t(
        'searchPage.titleMappingDialog.confirmation',
        'Map "{{original}}" to "{{mapped}}"?',
        {
          original: media.label(),
          mapped: season.title,
        }
      ),
      cancelText: t(
        'searchPage.titleMappingDialog.searchOnly',
        'No, just search'
      ),
      confirmText: t('common.confirm', 'Confirm'),
      onCancel: () => {
        onProceed(season)
      },
      onConfirm: async () => {
        await addSeasonMapMutation.mutateAsync({
          identity: media.identity,
          displayTitle: media.title,
          year: media.year,
          providerConfigId: season.providerConfigId,
          seasonId: season.id,
        })
        onProceed(season)
      },
    })
  }
}
