import {
  CheckCircle,
  Error as ErrorIcon,
  HourglassEmpty,
  PauseCircle,
  RemoveCircleOutlined,
  Warning,
} from '@mui/icons-material'
import { Box, Button, CircularProgress, Stack, Typography } from '@mui/material'
import type { TFunction } from 'i18next'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { StageRecord } from '@/content/controller/danmaku/integration/trace/useMatchingTrace'
import { PopupTab, usePopup } from '@/content/controller/store/popupStore'
import { useStore } from '@/content/controller/store/store'
import type { AutomationStatus } from '../automationStatus'
import { stageLabel, stageSummary } from './stageText'

interface Action {
  label: string
  onClick: () => void
}

interface Line {
  icon: ReactNode
  text: string
  action?: Action
}

const ICON_SX = { fontSize: 18 }

function recordText(t: TFunction, record: StageRecord) {
  return stageSummary(t, record) ?? stageLabel(t, record.stage)
}

function lineFor(
  t: TFunction,
  status: AutomationStatus,
  actions: {
    setUp: () => void
    resume: () => void
    pick: () => void
    search: () => void
  }
): Line {
  switch (status.kind) {
    case 'off':
      return {
        icon: <RemoveCircleOutlined color="disabled" sx={ICON_SX} />,
        text: t('integration.status.off', 'Off for this site'),
      }
    case 'notSetUp':
      return {
        icon: <Warning color="warning" sx={ICON_SX} />,
        text: t('integration.status.notSetUp', 'No rules for this site yet'),
        action: {
          label: t('integration.status.setUp', 'Set up rules'),
          onClick: actions.setUp,
        },
      }
    case 'tooBroad':
      return {
        icon: <Warning color="warning" sx={ICON_SX} />,
        text: t(
          'integration.status.tooBroad',
          'The URL pattern is too broad for AI. Narrow it to video pages.'
        ),
      }
    case 'paused':
      return {
        icon: <PauseCircle color="disabled" sx={ICON_SX} />,
        text: t('integration.status.paused', 'Paused on this tab'),
        action: {
          label: t('integration.status.resume', 'Resume'),
          onClick: actions.resume,
        },
      }
    case 'noVideo':
      return {
        icon: <HourglassEmpty color="disabled" sx={ICON_SX} />,
        text: t('integration.status.noVideo', 'Waiting for a video'),
      }
    case 'watching':
      return {
        icon: <HourglassEmpty color="disabled" sx={ICON_SX} />,
        text: t('integration.status.watching', 'Watching this page'),
      }
    case 'running':
      return {
        icon: <CircularProgress size={16} />,
        text: t('integration.status.running', 'Finding comments…'),
      }
    case 'needsPick':
      return {
        icon: <Warning color="warning" sx={ICON_SX} />,
        text: recordText(t, status.record),
        action: {
          label: t('integration.status.pick', 'Pick season'),
          onClick: actions.pick,
        },
      }
    case 'showing':
      return {
        icon: <CheckCircle color="success" sx={ICON_SX} />,
        text: t('integration.status.showing', 'Comments are showing'),
      }
    case 'failed':
      return {
        icon: <ErrorIcon color="error" sx={ICON_SX} />,
        text: recordText(t, status.record),
        action: {
          label: t('integration.status.search', 'Search manually'),
          onClick: actions.search,
        },
      }
    case 'stopped':
      return {
        icon: <RemoveCircleOutlined color="disabled" sx={ICON_SX} />,
        text: t(
          'integration.trace.reason.cancelled',
          'Stopped, the page moved on'
        ),
      }
  }
}

export function AutomationStatusLine({ status }: { status: AutomationStatus }) {
  const { t } = useTranslation()
  const toggleEditor = useStore.use.integrationForm().toggleEditor
  const toggleManualMode = useStore.use.danmaku().toggleManualMode
  const { setTab, open } = usePopup()

  const line = lineFor(t, status, {
    setUp: () => toggleEditor(true),
    resume: () => toggleManualMode(false),
    pick: () => setTab(PopupTab.Selector),
    search: () => open({ tab: PopupTab.Search }),
  })

  return (
    <Stack
      direction="row"
      spacing={1}
      data-testid="automation-status"
      data-status={status.kind}
      sx={{ alignItems: 'center', minHeight: 32 }}
    >
      <Box sx={{ width: 18, display: 'flex' }}>{line.icon}</Box>
      <Typography variant="body2" sx={{ flex: 1, minWidth: 0 }}>
        {line.text}
      </Typography>
      {line.action && (
        <Button size="small" onClick={line.action.onClick}>
          {line.action.label}
        </Button>
      )}
    </Stack>
  )
}
