import { DialogContentText } from '@mui/material'
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

interface SeasonDeleteMessageProps {
  seasonCount: number
  otherEpisodeCount?: number
}

export const SeasonDeleteMessage = ({
  seasonCount,
  otherEpisodeCount = 0,
}: SeasonDeleteMessageProps): ReactElement => {
  const { t } = useTranslation()

  return (
    <>
      <DialogContentText>
        {t(
          'mountPage.confirmDeleteSeasons',
          'Delete {{count}} whole seasons? All of their episodes are deleted, including any the filter hides, along with their follows and title mappings. This cannot be undone.',
          { count: seasonCount }
        )}
      </DialogContentText>
      {otherEpisodeCount > 0 && (
        <DialogContentText sx={{ mt: 1 }}>
          {t(
            'mountPage.confirmDeleteOtherEpisodes',
            '{{count}} other selected episodes are deleted too.',
            { count: otherEpisodeCount }
          )}
        </DialogContentText>
      )}
    </>
  )
}
