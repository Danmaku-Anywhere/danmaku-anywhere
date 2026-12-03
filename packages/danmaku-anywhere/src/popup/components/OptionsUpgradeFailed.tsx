import { Box, Button, Stack, Typography } from '@mui/material'
import { useMutation } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { useDialog } from '@/common/components/Dialog/dialogStore'
import { GlobalDialog } from '@/common/components/Dialog/GlobalDialog'
import { ErrorMessage } from '@/common/components/ErrorMessage'
import { useInjectService } from '@/common/hooks/useInjectService'
import type { ReadinessState } from '@/common/options/readinessService/ReadinessService'
import { useOptionsReadiness } from '@/common/options/readinessService/useOptionsReadiness'
import { optionStoreLabel } from '@/common/options/upgrade/optionStoreLabel'
import {
  type OptionsUpgrader,
  OptionsUpgraderSymbol,
} from '@/common/options/upgrade/OptionsUpgrader'
import { downloadRecoveryCopy } from './downloadRecoveryCopy'

interface MigrationFailure {
  store: string
  message: string
}

function migrationFailureOf(
  readiness: ReadinessState
): MigrationFailure | undefined {
  if (readiness.status !== 'failed' || readiness.migrationStore === undefined) {
    return undefined
  }
  return { store: readiness.migrationStore, message: readiness.message }
}

export function OptionsUpgradeFailed() {
  const { t } = useTranslation()
  const dialog = useDialog()
  const readiness = useOptionsReadiness()
  const upgrader = useInjectService<OptionsUpgrader>(OptionsUpgraderSymbol)
  const retry = useMutation({
    mutationFn: () => upgrader.upgrade(),
  })
  const reset = useMutation({
    mutationFn: async (store: string) => {
      const copy = await upgrader.saveRecoveryCopy(store)
      // A Save As dialog closes the popup, so the reset is sent before the
      // download starts. The copy stays on the Backup page either way.
      await Promise.all([
        upgrader.resetStore(store, copy.id),
        downloadRecoveryCopy(copy),
      ])
    },
  })

  const migrationFailure = migrationFailureOf(readiness)

  function confirmReset(store: string) {
    const name = optionStoreLabel(store)
    dialog.confirm({
      title: t('optionsUpgrade.reset.title', 'Reset {{name}}?', { name }),
      content: t(
        'optionsUpgrade.reset.description',
        'What is saved in {{name}} now is kept as a recovery copy and downloaded as a file. Then {{name}} goes back to the defaults.',
        { name }
      ),
      confirmText: t('optionsUpgrade.reset.confirm', 'Reset'),
      confirmButtonProps: { color: 'warning' },
      onConfirm: async () => {
        await reset.mutateAsync(store)
      },
    })
  }

  return (
    <Box
      data-testid="options-upgrade-failed"
      sx={{ height: 1, px: 4, textAlign: 'center' }}
    >
      <GlobalDialog />
      <ErrorMessage
        message={t(
          'optionsUpgrade.failed',
          'Your settings could not be updated for this version. They have been kept as they were.'
        )}
        action={
          <>
            {migrationFailure && (
              <Stack
                data-testid="options-upgrade-failed-store"
                data-store={migrationFailure.store}
                spacing={1}
                sx={{ mt: 1, alignItems: 'center' }}
              >
                <Typography variant="body2">
                  {t(
                    'optionsUpgrade.migrationFailed',
                    '{{name}} holds data this version cannot read.',
                    { name: optionStoreLabel(migrationFailure.store) }
                  )}
                </Typography>
                <Typography
                  variant="caption"
                  color="text.secondary"
                  sx={{ wordBreak: 'break-word' }}
                >
                  {migrationFailure.message}
                </Typography>
                <Button
                  size="small"
                  color="warning"
                  disabled={reset.isPending}
                  onClick={() => confirmReset(migrationFailure.store)}
                >
                  {t('optionsUpgrade.reset.button', 'Reset {{name}}', {
                    name: optionStoreLabel(migrationFailure.store),
                  })}
                </Button>
              </Stack>
            )}
            {reset.isError && (
              <Typography variant="body2" color="error" sx={{ mt: 1 }}>
                {t(
                  'optionsUpgrade.reset.failed',
                  'The reset did not finish. Try again.'
                )}
              </Typography>
            )}
            <Button
              variant="contained"
              loading={retry.isPending}
              onClick={() => retry.mutate()}
              sx={{ mt: 2 }}
            >
              {t('common.retry', 'Retry')}
            </Button>
          </>
        }
        size={200}
      />
    </Box>
  )
}
