import { useTranslation } from 'react-i18next'
import { useExtensionOptions } from '@/common/options/extensionOptions/useExtensionOptions'
import {
  type PlayerGroup,
  settingConfigs,
} from '@/common/settings/settingConfigs'
import { OptionsPageToolBar } from '@/popup/components/OptionsPageToolbar'
import { OptionsPageLayout } from '@/popup/layout/OptionsPageLayout'
import { DeclarativeToggleSetting } from '@/popup/pages/options/components/DeclarativeToggleSetting'
import {
  SettingsGroup,
  SettingsGroupLabel,
} from '@/popup/pages/options/components/settings/SettingsGroup'

export const PlayerOptions = () => {
  const { t } = useTranslation()
  const { data, partialUpdate, isLoading } = useExtensionOptions()
  const groups: { group: PlayerGroup; label: string }[] = [
    {
      group: 'controls',
      label: t('optionsPage.player.inPlayerControls', 'In-player controls'),
    },
    {
      group: 'timeline',
      label: t('optionsPage.player.timelineGroup', 'Danmaku timeline'),
    },
  ]

  return (
    <OptionsPageLayout>
      <OptionsPageToolBar
        title={t('optionsPage.pages.player', 'Player Settings')}
      />
      {groups.map(({ group, label }) => (
        <div key={group}>
          <SettingsGroupLabel>{label}</SettingsGroupLabel>
          <SettingsGroup sx={{ mb: 1.75 }}>
            {settingConfigs.player
              .filter((config) => config.group === group)
              .map((config) => (
                <DeclarativeToggleSetting
                  key={config.id}
                  config={config}
                  state={data}
                  onUpdate={partialUpdate}
                  isLoading={isLoading}
                />
              ))}
          </SettingsGroup>
        </div>
      ))}
    </OptionsPageLayout>
  )
}
