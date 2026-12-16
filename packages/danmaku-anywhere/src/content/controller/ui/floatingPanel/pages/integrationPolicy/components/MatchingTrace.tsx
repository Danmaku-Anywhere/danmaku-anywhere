import {
  Block,
  CheckCircle,
  ContentCopy,
  Error as ErrorIcon,
  HourglassEmpty,
  RadioButtonUnchecked,
  RemoveCircleOutlined,
} from '@mui/icons-material'
import {
  Box,
  CircularProgress,
  IconButton,
  Link,
  MenuItem,
  Select,
  Stack,
  Tooltip,
  Typography,
} from '@mui/material'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useToast } from '@/common/components/Toast/toastStore'
import { copyToClipboard } from '@/common/utils/copyToClipboard'
import { redactTrace } from '@/content/controller/danmaku/integration/trace/redactTrace'
import {
  type StageRecord,
  type StageStatus,
  type TraceRun,
  type TraceStage,
  useMatchingTrace,
} from '@/content/controller/danmaku/integration/trace/useMatchingTrace'
import { currentRun } from '../automationStatus'
import { stageBranch, stageLabel, stageSummary } from './stageText'

const LATEST = 'latest'

function StatusIcon({ status }: { status?: StageStatus }) {
  const sx = { fontSize: 16 }
  switch (status) {
    case 'running':
      return <CircularProgress size={14} />
    case 'waiting':
      return <HourglassEmpty color="warning" sx={sx} />
    case 'ok':
      return <CheckCircle color="success" sx={sx} />
    case 'skipped':
      return <RemoveCircleOutlined color="disabled" sx={sx} />
    case 'failed':
      return <ErrorIcon color="error" sx={sx} />
    case 'cancelled':
      return <Block color="disabled" sx={sx} />
    case undefined:
      return <RadioButtonUnchecked color="disabled" sx={sx} />
  }
}

function formatDuration(record: StageRecord) {
  if (record.endedAt === undefined) {
    return undefined
  }
  const ms = record.endedAt - record.startedAt
  if (ms < 1000) {
    return `${ms} ms`
  }
  return `${(ms / 1000).toFixed(1)} s`
}

function StageRow({
  stage,
  record,
  action,
}: {
  stage: TraceStage
  record?: StageRecord
  action?: { label: string; onClick: () => void }
}) {
  const { t } = useTranslation()
  const duration = record && formatDuration(record)
  const detail = record
    ? [stageBranch(t, record), stageSummary(t, record)]
        .filter(Boolean)
        .join(' · ')
    : undefined

  return (
    <Stack
      direction="row"
      spacing={1}
      data-testid={`trace-stage-${stage}`}
      data-status={record?.status ?? 'pending'}
      sx={{ alignItems: 'center', py: 0.25, minWidth: 0 }}
    >
      <Box sx={{ width: 16, display: 'flex', flexShrink: 0 }}>
        <StatusIcon status={record?.status} />
      </Box>
      <Typography
        variant="body2"
        color={record ? 'text.primary' : 'text.disabled'}
        sx={{ flexShrink: 0 }}
      >
        {stageLabel(t, stage)}
      </Typography>
      <Typography
        variant="caption"
        color="text.secondary"
        noWrap
        title={detail}
        sx={{ flex: 1, minWidth: 0 }}
      >
        {detail}
      </Typography>
      {action && (
        <Link
          component="button"
          variant="caption"
          onClick={action.onClick}
          sx={{ flexShrink: 0 }}
        >
          {action.label}
        </Link>
      )}
      {duration && (
        <Typography
          variant="caption"
          color="text.disabled"
          sx={{ flexShrink: 0 }}
        >
          {duration}
        </Typography>
      )}
    </Stack>
  )
}

const OBSERVATION_STAGES: TraceStage[] = ['capture', 'parse']
const ATTEMPT_STAGES: TraceStage[] = ['match', 'fetch', 'mount']

interface Row {
  stage: TraceStage
  record?: StageRecord
}

function rowsOf(records: StageRecord[]): Row[] {
  return records.map((record) => ({ stage: record.stage, record }))
}

// Rows for every trunk stage, so a stage that has not happened yet still
// shows where the run stopped.
function withPending(stages: TraceStage[], records: StageRecord[]): Row[] {
  const missing = stages
    .filter((stage) => !records.some((record) => record.stage === stage))
    .map((stage) => ({ stage }))
  return [...rowsOf(records), ...missing]
}

function attemptRows(records: StageRecord[], isLast: boolean) {
  if (isLast) {
    return withPending(ATTEMPT_STAGES, records)
  }
  return rowsOf(records)
}

function RunView({
  observation,
  run,
  onViewMapping,
}: {
  observation: StageRecord[]
  run?: TraceRun
  onViewMapping?: () => void
}) {
  const { t } = useTranslation()
  const attempts = run?.attempts ?? []
  const lastAttempt = attempts.at(-1)

  function actionFor(record?: StageRecord) {
    if (
      !onViewMapping ||
      record?.stage !== 'commit' ||
      record.status !== 'ok'
    ) {
      return undefined
    }
    return {
      label: t('integration.trace.viewMapping', 'View'),
      onClick: onViewMapping,
    }
  }

  return (
    <Box>
      {withPending(OBSERVATION_STAGES, observation).map(({ stage, record }) => (
        <StageRow key={`obs-${stage}`} stage={stage} record={record} />
      ))}
      {run && run.droppedAttempts > 0 && (
        <Typography variant="caption" color="text.secondary">
          {t(
            'integration.trace.droppedAttempts',
            '{{count}} earlier attempts are not shown',
            { count: run.droppedAttempts }
          )}
        </Typography>
      )}
      {attempts.map((attempt) => (
        <Box key={attempt.n} data-testid={`trace-attempt-${attempt.n}`}>
          {attempts.length > 1 && (
            <Typography
              variant="caption"
              color="text.secondary"
              sx={{ display: 'block', mt: 0.5 }}
            >
              {t('integration.trace.attempt', 'Attempt {{n}}', {
                n: attempt.n,
              })}
            </Typography>
          )}
          {attemptRows(attempt.stages, attempt === lastAttempt).map(
            ({ stage, record }, i) => (
              <StageRow
                key={`${stage}-${i}`}
                stage={stage}
                record={record}
                action={actionFor(record)}
              />
            )
          )}
        </Box>
      ))}
      {!lastAttempt &&
        ATTEMPT_STAGES.map((stage) => <StageRow key={stage} stage={stage} />)}
    </Box>
  )
}

function runLabel(run: TraceRun) {
  const time = new Date(run.startedAt).toLocaleTimeString()
  const media = run.observation.find((record) => record.stage === 'parse')
    ?.detail.media
  if (!media) {
    return time
  }
  return `${time} · ${media}`
}

/** `onViewMapping` opens the mapping the current run saved. */
export function MatchingTrace({
  onViewMapping,
}: {
  onViewMapping?: () => void
}) {
  const { t } = useTranslation()
  const { toast } = useToast()
  const observation = useMatchingTrace((s) => s.observation)
  const runs = useMatchingTrace((s) => s.runs)
  const [selected, setSelected] = useState<number | typeof LATEST>(LATEST)

  const picked = runs.find((run) => run.id === selected)

  let shownRun: TraceRun | undefined
  let shownObservation: StageRecord[]
  if (picked) {
    shownRun = picked
    shownObservation = picked.observation
  } else if (!observation) {
    shownRun = runs.at(-1)
    shownObservation = shownRun?.observation ?? []
  } else {
    shownRun = currentRun(observation, runs)
    shownObservation = observation.stages
  }

  async function copyTrace() {
    await copyToClipboard(
      JSON.stringify(redactTrace(shownObservation, shownRun), null, 2)
    )
    toast.success(t('integration.trace.copied', 'Trace copied without titles'))
  }

  return (
    <Box data-testid="matching-trace">
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
        <Select
          variant="standard"
          disableUnderline
          size="small"
          value={picked ? picked.id : LATEST}
          onChange={(e) => {
            const value = e.target.value
            setSelected(value === LATEST ? LATEST : Number(value))
          }}
          inputProps={{ 'aria-label': t('integration.trace.run', 'Run') }}
          sx={{
            flex: 1,
            minWidth: 0,
            typography: 'caption',
            color: 'text.secondary',
          }}
        >
          <MenuItem value={LATEST}>
            {t('integration.trace.latest', 'Latest')}
          </MenuItem>
          {[...runs].reverse().map((run) => (
            <MenuItem key={run.id} value={run.id}>
              {runLabel(run)}
            </MenuItem>
          ))}
        </Select>
        <Tooltip
          title={t(
            'integration.trace.copy',
            'Copy this run for a bug report. Titles and errors are left out.'
          )}
        >
          <span>
            <IconButton
              size="small"
              disabled={!shownRun && shownObservation.length === 0}
              onClick={() => void copyTrace()}
              aria-label={t('integration.trace.copyLabel', 'Copy trace')}
            >
              <ContentCopy sx={{ fontSize: 16 }} />
            </IconButton>
          </span>
        </Tooltip>
      </Stack>
      <RunView
        observation={shownObservation}
        run={shownRun}
        onViewMapping={picked ? undefined : onViewMapping}
      />
    </Box>
  )
}
