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
  Chip,
  CircularProgress,
  IconButton,
  MenuItem,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material'
import type { TFunction } from 'i18next'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { MATCHING_STRATEGY_LABEL } from '@/common/anime/MatchingStrategyType'
import { useToast } from '@/common/components/Toast/toastStore'
import { integrationData } from '@/common/options/mountConfig/integrationData'
import { copyToClipboard } from '@/common/utils/copyToClipboard'
import { redactTrace } from '@/content/controller/danmaku/integration/trace/redactTrace'
import {
  type StageRecord,
  type StageStatus,
  type TraceRun,
  type TraceStage,
  useMatchingTrace,
} from '@/content/controller/danmaku/integration/trace/useMatchingTrace'

const LATEST = 'latest'

function stageLabel(t: TFunction, stage: TraceStage) {
  switch (stage) {
    case 'capture':
      return t('integration.trace.stage.capture', 'Read page')
    case 'parse':
      return t('integration.trace.stage.parse', 'Parse title')
    case 'selection':
      return t('integration.trace.stage.selection', 'Pick season')
    case 'match':
      return t('integration.trace.stage.match', 'Find episode')
    case 'fetch':
      return t('integration.trace.stage.fetch', 'Fetch comments')
    case 'mount':
      return t('integration.trace.stage.mount', 'Show comments')
    case 'commit':
      return t('integration.trace.stage.commit', 'Save title mapping')
  }
}

function summaryOf(t: TFunction, record: StageRecord) {
  const { detail } = record
  if (record.status === 'cancelled') {
    return t('integration.trace.reason.cancelled', 'Stopped, the page moved on')
  }
  switch (record.reason) {
    case 'waitingForNodes':
      return t(
        'integration.trace.reason.waitingForNodes',
        'Waiting for the title elements to appear'
      )
    case 'waitingForPage':
      return t(
        'integration.trace.reason.waitingForPage',
        'Waiting for the page to settle'
      )
    case 'nodesFound':
      return t(
        'integration.trace.reason.nodesFound',
        'Found the title elements'
      )
    case 'pageRead':
      return t('integration.trace.reason.pageRead', 'Read the page')
    case 'captureFailed':
      return t(
        'integration.trace.reason.captureFailed',
        'Could not read the page: {{error}}',
        {
          error: detail.error,
        }
      )
    case 'parsing':
      return t('integration.trace.reason.parsing', 'AI is reading the title')
    case 'parsed':
      return detail.media
    case 'parseFailed':
      return t(
        'integration.trace.reason.parseFailed',
        'Could not parse the title: {{error}}',
        { error: detail.error }
      )
    case 'noMedia':
      return t('integration.trace.reason.noMedia', 'No show found on the page')
    case 'seasonPicked':
      return detail.season
    case 'matching':
      return t('integration.trace.reason.matching', 'Looking up the episode')
    case 'resolved':
      if (detail.season) {
        return `${detail.season} · ${detail.episode}`
      }
      return detail.episode
    case 'needsSelection':
      return t(
        'integration.trace.reason.needsSelection',
        '{{count}} seasons could match, pick one',
        { count: detail.seasonCount }
      )
    case 'seasonsOffered':
      return t(
        'integration.trace.reason.seasonsOffered',
        '{{count}} seasons could match',
        { count: detail.seasonCount }
      )
    case 'notFound':
      return t('integration.trace.reason.notFound', 'No matching episode found')
    case 'matchFailed':
      return t(
        'integration.trace.reason.matchFailed',
        'The lookup failed: {{error}}',
        { error: detail.error }
      )
    case 'fetching':
      return t('integration.trace.reason.fetching', 'Fetching comments')
    case 'fetched':
      return t('integration.trace.reason.fetched', '{{count}} comments', {
        count: detail.commentCount,
      })
    case 'unchanged':
      return t(
        'integration.trace.reason.unchanged',
        'Stored comments are already the latest'
      )
    case 'localEpisode':
      return t(
        'integration.trace.reason.localEpisode',
        'Local file, nothing to fetch'
      )
    case 'fetchFailed':
      return t(
        'integration.trace.reason.fetchFailed',
        'Fetching failed: {{error}}',
        { error: detail.error }
      )
    case 'mounting':
      return t(
        'integration.trace.reason.mounting',
        'Sending comments to the player'
      )
    case 'mounted':
      return t('integration.trace.reason.mounted', 'Comments are showing')
    case 'mountFailed':
      return t(
        'integration.trace.reason.mountFailed',
        'The player did not take the comments: {{error}}',
        { error: detail.error }
      )
    case 'committing':
      return t('integration.trace.reason.committing', 'Saving')
    case 'committed':
      return t(
        'integration.trace.reason.committed',
        'Saved, so later episodes match straight away'
      )
    case 'sightingRecorded':
      return t(
        'integration.trace.reason.sightingRecorded',
        'Noted where this title was seen'
      )
    case 'mappingUnchanged':
      return t('integration.trace.reason.mappingUnchanged', 'Already saved')
    case 'mappingKeptManual':
      return t(
        'integration.trace.reason.mappingKeptManual',
        'Kept the mapping you saved by hand'
      )
    case 'mappingKeptStale':
      return t(
        'integration.trace.reason.mappingKeptStale',
        'Not saved, the mapping changed while matching'
      )
    case 'commitFailed':
      return t(
        'integration.trace.reason.commitFailed',
        'Could not save the mapping: {{error}}',
        { error: detail.error }
      )
  }
}

function StatusIcon({ status }: { status?: StageStatus }) {
  const sx = { fontSize: 18 }
  switch (status) {
    case 'running':
      return <CircularProgress size={16} />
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

function branchOf(t: TFunction, record: StageRecord) {
  const { source, parser, strategy } = record.detail
  if (strategy) {
    return MATCHING_STRATEGY_LABEL[strategy]()
  }
  if (parser === 'ai') {
    return t('integration.trace.parser.ai', 'AI')
  }
  if (parser === 'rules') {
    return t('integration.trace.parser.rules', 'Rules')
  }
  if (source) {
    return integrationData[source].label()
  }
  return undefined
}

function StageRow({
  stage,
  record,
}: {
  stage: TraceStage
  record?: StageRecord
}) {
  const { t } = useTranslation()
  const branch = record && branchOf(t, record)
  const duration = record && formatDuration(record)

  return (
    <Stack
      direction="row"
      spacing={1}
      data-testid={`trace-stage-${stage}`}
      data-status={record?.status ?? 'pending'}
      sx={{ alignItems: 'flex-start', py: 0.5 }}
    >
      <Box sx={{ width: 18, pt: 0.25, display: 'flex' }}>
        <StatusIcon status={record?.status} />
      </Box>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
          <Typography variant="body2">{stageLabel(t, stage)}</Typography>
          {branch && <Chip label={branch} size="small" variant="outlined" />}
          <Box sx={{ flex: 1 }} />
          {duration && (
            <Typography variant="caption" color="text.secondary">
              {duration}
            </Typography>
          )}
        </Stack>
        {record && (
          <Typography
            variant="caption"
            color="text.secondary"
            sx={{ display: 'block', overflowWrap: 'anywhere' }}
          >
            {summaryOf(t, record)}
          </Typography>
        )}
      </Box>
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
}: {
  observation: StageRecord[]
  run?: TraceRun
}) {
  const { t } = useTranslation()
  const attempts = run?.attempts ?? []
  const lastAttempt = attempts.at(-1)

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
              variant="overline"
              color="text.secondary"
              sx={{ display: 'block', mt: 1 }}
            >
              {t('integration.trace.attempt', 'Attempt {{n}}', {
                n: attempt.n,
              })}
            </Typography>
          )}
          {attemptRows(attempt.stages, attempt === lastAttempt).map(
            ({ stage, record }, i) => (
              <StageRow key={`${stage}-${i}`} stage={stage} record={record} />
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

export function MatchingTrace() {
  const { t } = useTranslation()
  const { toast } = useToast()
  const observation = useMatchingTrace((s) => s.observation)
  const runs = useMatchingTrace((s) => s.runs)
  const [selected, setSelected] = useState<number | typeof LATEST>(LATEST)

  const latestRun = runs.at(-1)
  const picked = runs.find((run) => run.id === selected)

  let shownRun: TraceRun | undefined
  let shownObservation: StageRecord[]
  if (picked) {
    shownRun = picked
    shownObservation = picked.observation
  } else if (!observation) {
    shownRun = latestRun
    shownObservation = latestRun?.observation ?? []
  } else {
    // A run from before the observer last restarted belongs to another video.
    if (latestRun && latestRun.startedAt >= observation.startedAt) {
      shownRun = latestRun
    }
    shownObservation = observation.stages
  }

  async function copyTrace() {
    await copyToClipboard(
      JSON.stringify(redactTrace(shownObservation, shownRun), null, 2)
    )
    toast.success(t('integration.trace.copied', 'Trace copied without titles'))
  }

  return (
    <Box data-testid="matching-trace" sx={{ mt: 2 }}>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 1 }}>
        <TextField
          select
          size="small"
          fullWidth
          label={t('integration.trace.run', 'Run')}
          value={picked ? picked.id : LATEST}
          onChange={(e) => {
            const value = e.target.value
            setSelected(value === LATEST ? LATEST : Number(value))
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
        </TextField>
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
              <ContentCopy fontSize="small" />
            </IconButton>
          </span>
        </Tooltip>
      </Stack>
      <RunView observation={shownObservation} run={shownRun} />
    </Box>
  )
}
