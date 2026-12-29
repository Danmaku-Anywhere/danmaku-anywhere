import { MenuItem, Select } from '@mui/material'
import type { SelectSettingConfig } from '@/common/settings/settingConfigs'
import { SettingsStaticRow } from './settings/SettingsGroup'

interface DeclarativeSelectSettingProps<S> {
  config: SelectSettingConfig<S>
  state: S
  onUpdate: (update: Partial<S>) => Promise<void> | void
  isLoading?: boolean
}

export function DeclarativeSelectSetting<S>({
  config,
  state,
  onUpdate,
  isLoading,
}: DeclarativeSelectSettingProps<S>) {
  function handleSelect(value: string) {
    const option = config.options.find((item) => item.value === value)
    if (option) {
      void onUpdate(option.update)
    }
  }

  return (
    <SettingsStaticRow
      title={config.label()}
      subtitle={config.description?.()}
      right={
        <Select
          variant="standard"
          disableUnderline
          value={config.getValue(state)}
          onChange={(event) => handleSelect(event.target.value)}
          disabled={isLoading}
          SelectDisplayProps={{ 'aria-label': config.label() }}
          sx={{
            flexShrink: 0,
            color: 'text.secondary',
            typography: 'body2',
          }}
        >
          {config.options.map((option) => (
            <MenuItem key={option.value} value={option.value}>
              {option.label()}
            </MenuItem>
          ))}
        </Select>
      }
    />
  )
}
