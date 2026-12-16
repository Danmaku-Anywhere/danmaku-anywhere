import { identityKey } from '@danmaku-anywhere/media-title'
import { Share, Upload } from '@mui/icons-material'
import { Button, Stack } from '@mui/material'
import { useTranslation } from 'react-i18next'
import { ScrollBox } from '@/common/components/layout/ScrollBox'
import { TabLayout } from '@/common/components/layout/TabLayout'
import { TabToolbar } from '@/common/components/layout/TabToolbar'
import type { DAMenuItemConfig } from '@/common/components/Menu/DAMenuItemConfig'
import { DrilldownMenu } from '@/common/components/Menu/DrilldownMenu'
import { SegmentedTabs } from '@/common/components/SegmentedTabs'
import { useExportShareCode } from '@/common/options/combinedPolicy/useExportShareCode'
import { useImportShareCodeDialog } from '@/common/options/combinedPolicy/useImportShareCodeDialog'
import { isConfigPermissive } from '@/common/options/mountConfig/isPermissive'
import type { AutomationMode } from '@/common/options/mountConfig/schema'
import { useEditMountConfig } from '@/common/options/mountConfig/useMountConfig'
import { useActiveConfig } from '@/content/controller/common/context/useActiveConfig'
import { useActiveIntegration } from '@/content/controller/common/context/useActiveIntegration'
import { useMatchingTrace } from '@/content/controller/danmaku/integration/trace/useMatchingTrace'
import { usePopup } from '@/content/controller/store/popupStore'
import { useStore } from '@/content/controller/store/store'
import { AutomationStatusLine } from '@/content/controller/ui/floatingPanel/pages/integrationPolicy/components/AutomationStatusLine'
import { MatchingTrace } from '@/content/controller/ui/floatingPanel/pages/integrationPolicy/components/MatchingTrace'
import { AiSettingsEditor } from '@/content/controller/ui/floatingPanel/pages/integrationPolicy/editor/AiSettingsEditor'
import { IntegrationEditor } from '@/content/controller/ui/floatingPanel/pages/integrationPolicy/editor/IntegrationEditor'
import { automationStatus, currentRun } from './automationStatus'

function isAutomationMode(value: string): value is AutomationMode {
  return value === 'xpath' || value === 'ai' || value === 'manual'
}

export const IntegrationPage = () => {
  const { t } = useTranslation()
  const activeConfig = useActiveConfig()
  const activeIntegration = useActiveIntegration()
  const { showEditor, showAiEditor, toggleEditor, toggleAiEditor } =
    useStore.use.integrationForm()
  const hasVideo = useStore((s) => s.frame.activeFrame?.hasVideo ?? false)
  const isPaused = useStore((s) => s.danmaku.isManual)
  const mediaInfo = useStore((s) => s.integration.mediaInfo)
  const observation = useMatchingTrace((s) => s.observation)
  const runs = useMatchingTrace((s) => s.runs)
  const showMapping = usePopup.use.showMapping()
  const { setMode } = useEditMountConfig()

  const handleImportShare = useImportShareCodeDialog(
    activeConfig.id
      ? { type: 'integration', configId: activeConfig.id }
      : { type: 'config' }
  )
  const handleExportShare = useExportShareCode()

  if (showEditor) {
    return <IntegrationEditor />
  }

  if (showAiEditor) {
    return <AiSettingsEditor />
  }

  const mode = activeConfig.mode
  const status = automationStatus({
    mode,
    hasIntegration: !!activeIntegration,
    isPermissive: isConfigPermissive(activeConfig),
    isPaused,
    hasVideo,
    observation: observation?.stages ?? [],
    run: currentRun(observation, runs),
  })

  const handleModeChange = (value: string) => {
    if (isAutomationMode(value) && value !== mode && activeConfig.id) {
      void setMode.mutate({ id: activeConfig.id, mode: value })
    }
  }

  const menuItems: DAMenuItemConfig[] = [
    {
      id: 'import',
      label: t('configPage.importShareCode', 'Import Share Code'),
      icon: <Upload />,
      onClick: handleImportShare,
    },
  ]
  if (activeConfig.integration) {
    menuItems.push({
      id: 'export-share',
      label: t('configPage.copyShareCode', 'Copy Share Code'),
      onClick: () => handleExportShare(activeConfig),
      icon: <Share />,
    })
  }

  let settingsButton = null
  if (mode === 'xpath' && activeIntegration) {
    settingsButton = (
      <Button size="small" onClick={() => toggleEditor(true)}>
        {t('integration.editRules', 'Edit rules')}
      </Button>
    )
  } else if (mode === 'ai') {
    settingsButton = (
      <Button size="small" onClick={() => toggleAiEditor(true)}>
        {t('integration.aiSettings', 'AI settings')}
      </Button>
    )
  }

  const showTrace =
    status.kind !== 'off' &&
    status.kind !== 'notSetUp' &&
    status.kind !== 'tooBroad'

  let viewMapping: (() => void) | undefined
  if (mediaInfo) {
    const id = identityKey(mediaInfo.identity)
    viewMapping = () => showMapping(id)
  }

  return (
    <TabLayout>
      <TabToolbar title={t('tabs.integration', 'Automation')}>
        <DrilldownMenu
          ButtonProps={{ edge: 'end', size: 'small' }}
          dense
          items={menuItems}
        />
      </TabToolbar>
      <ScrollBox
        sx={{
          px: 2,
          pb: 2,
          flexGrow: 1,
          display: 'flex',
          flexDirection: 'column',
          gap: 1.5,
          overflowX: 'hidden',
        }}
      >
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
          <Stack sx={{ flex: 1 }}>
            <SegmentedTabs
              value={mode}
              onChange={handleModeChange}
              aria-label={t('integration.modeLabel', 'How this site is read')}
              items={[
                { value: 'xpath', label: t('integration.modeRules', 'Rules') },
                { value: 'ai', label: t('integration.modeAi', 'AI') },
                { value: 'manual', label: t('integration.modeOff', 'Off') },
              ]}
            />
          </Stack>
          {settingsButton}
        </Stack>
        <AutomationStatusLine status={status} />
        {showTrace && <MatchingTrace onViewMapping={viewMapping} />}
      </ScrollBox>
    </TabLayout>
  )
}
