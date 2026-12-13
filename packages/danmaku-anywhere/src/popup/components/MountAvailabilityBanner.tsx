import { Close } from '@mui/icons-material'
import type { AlertColor } from '@mui/material'
import { Alert, Box, Button, Collapse, IconButton } from '@mui/material'
import type { ReactElement } from 'react'
import { useLayoutEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useToast } from '@/common/components/Toast/toastStore'
import { useExtensionOptions } from '@/common/options/extensionOptions/useExtensionOptions'
import { createMountConfig } from '@/common/options/mountConfig/constant'
import { useEditMountConfig } from '@/common/options/mountConfig/useMountConfig'
import { platform } from '@/common/platform/platform'
import { resolveTargetTab } from '@/common/rpc/targetTab'
import { useActiveTabInfo } from '@/popup/hooks/useActiveTabInfo'
import {
  bannerDismissalKey,
  useBannerDismissals,
} from '@/popup/hooks/useBannerDismissals'
import type { MountAvailability } from '@/popup/hooks/useMountAvailability'
import { useMountAvailability } from '@/popup/hooks/useMountAvailability'

type TFunc = ReturnType<typeof useTranslation>['t']

interface AlertDescriptor {
  severity: AlertColor
  message: string
  dismissible: boolean
  cta?: {
    label: string
    onClick: () => void
  }
}

interface AlertContext {
  onReloadPage: () => void
  onEnableExtension: () => void
  onCreateMountConfig: () => void
  onEnableMountConfig: (configId: string) => void
}

function describeAlert(
  av: MountAvailability,
  t: TFunc,
  ctx: AlertContext
): AlertDescriptor | null {
  switch (av.kind) {
    case 'connected':
    case 'checking':
      return null
    case 'pending':
      return {
        severity: 'info',
        dismissible: false,
        message: t(
          'mountPage.alert.pageNotConnected',
          'Waiting for the page to connect. Reload the page if this persists.'
        ),
        cta: {
          label: t('mountPage.alert.reload', 'Reload'),
          onClick: ctx.onReloadPage,
        },
      }
    case 'disabled':
      return {
        severity: 'warning',
        dismissible: true,
        message: t(
          'mountPage.alert.extensionDisabled',
          'Danmaku Anywhere is disabled on every site'
        ),
        cta: {
          label: t('mountPage.alert.enable', 'Enable'),
          onClick: ctx.onEnableExtension,
        },
      }
    case 'unsupported':
      return {
        severity: 'warning',
        dismissible: true,
        message: t(
          'mountPage.alert.pageUnsupported',
          'This page cannot host danmaku'
        ),
      }
    case 'disabledConfig':
      return {
        severity: 'info',
        dismissible: true,
        message: t(
          'mountPage.alert.siteDisabled',
          'Danmaku Anywhere is disabled on this site'
        ),
        cta: {
          label: t('mountPage.alert.enable', 'Enable'),
          onClick: () => ctx.onEnableMountConfig(av.configId),
        },
      }
    case 'noConfig':
      return {
        severity: 'info',
        dismissible: true,
        message: t(
          'mountPage.alert.siteNotEnabled',
          'Danmaku Anywhere is not enabled on this site yet'
        ),
        cta: {
          label: t('mountPage.alert.enable', 'Enable'),
          onClick: ctx.onCreateMountConfig,
        },
      }
  }
}

export const MountAvailabilityBanner = (): ReactElement => {
  const { t } = useTranslation()
  const toast = useToast.use.toast()
  const { partialUpdate: updateExtensionOptions } = useExtensionOptions()
  const { create: createMountConfigMutation, update: updateMountConfig } =
    useEditMountConfig()

  const availability = useMountAvailability()
  const tabInfo = useActiveTabInfo()
  const { isDismissed, dismiss } = useBannerDismissals()
  const dismissalKey = bannerDismissalKey(
    availability.kind,
    tabInfo?.pattern ?? ''
  )

  const [displayedAvailability, setDisplayedAvailability] =
    useState<MountAvailability | null>(null)

  const shouldShow =
    availability.kind !== 'connected' &&
    availability.kind !== 'checking' &&
    !isDismissed(dismissalKey)

  // Sync the displayed availability before paint so Collapse has content to
  // measure on the frame the banner opens. We clear on the Collapse onExited
  // callback below instead of tearing down mid-animation.
  useLayoutEffect(() => {
    if (shouldShow) {
      setDisplayedAvailability(availability)
    }
  }, [availability, shouldShow])

  const handleDismiss = () => {
    dismiss(dismissalKey)
  }

  const handleExited = () => {
    setDisplayedAvailability(null)
  }

  const handleCreateMountConfig = () => {
    if (availability.kind !== 'noConfig') {
      return
    }
    createMountConfigMutation.mutate(
      createMountConfig({
        patterns: [availability.pattern],
        name: availability.name,
      }),
      {
        onSuccess: toastEnabledOnSite,
        onError: (error) => {
          toast.error(error.message)
        },
      }
    )
  }

  const handleReloadPage = async () => {
    const tab = await resolveTargetTab()
    if (tab?.id === undefined) {
      return
    }
    await platform.tabs.reload(tab.id).catch((error: Error) => {
      toast.error(error.message)
    })
  }

  const handleEnableExtension = () => {
    updateExtensionOptions({ enabled: true }).catch((error: Error) => {
      toast.error(error.message)
    })
  }

  const toastEnabledOnSite = () => {
    toast.success(
      t(
        'mountPage.alert.enabledOnSite',
        'Enabled on this site. Reloading the page…'
      )
    )
  }

  const handleEnableMountConfig = (configId: string) => {
    updateMountConfig.mutate(
      { id: configId, config: { enabled: true } },
      {
        onSuccess: toastEnabledOnSite,
        onError: (error) => {
          toast.error(error.message)
        },
      }
    )
  }

  const isPending =
    createMountConfigMutation.isPending || updateMountConfig.isPending

  const descriptor = displayedAvailability
    ? describeAlert(displayedAvailability, t, {
        onReloadPage: () => void handleReloadPage(),
        onEnableExtension: handleEnableExtension,
        onCreateMountConfig: handleCreateMountConfig,
        onEnableMountConfig: handleEnableMountConfig,
      })
    : null

  return (
    <Collapse
      in={shouldShow && descriptor !== null}
      onExited={handleExited}
      // Pin to natural height in the popup's flex column — without this the
      // Box below (which has flexGrow=1) shrinks the banner by a couple of
      // pixels and the alert's bottom border clips into the content.
      sx={{ flexShrink: 0 }}
    >
      {descriptor && (
        <Alert
          data-testid={`mount-banner-${displayedAvailability?.kind}`}
          severity={descriptor.severity}
          square
          action={
            <AlertActions
              t={t}
              onDismiss={descriptor.dismissible ? handleDismiss : undefined}
              cta={descriptor.cta}
              ctaDisabled={isPending}
            />
          }
        >
          {descriptor.message}
        </Alert>
      )}
    </Collapse>
  )
}

interface AlertActionsProps {
  t: TFunc
  onDismiss?: () => void
  cta?: AlertDescriptor['cta']
  ctaDisabled: boolean
}

function AlertActions({ t, onDismiss, cta, ctaDisabled }: AlertActionsProps) {
  return (
    <Box
      sx={{
        display: 'flex',
        alignItems: 'center',
        gap: 0.5,
      }}
    >
      {cta && (
        <Button
          onClick={cta.onClick}
          disabled={ctaDisabled}
          data-testid="mount-banner-cta"
          size="small"
          color="inherit"
          variant="text"
        >
          {cta.label}
        </Button>
      )}
      {onDismiss && (
        <IconButton
          size="small"
          color="inherit"
          onClick={onDismiss}
          data-testid="mount-banner-dismiss"
          aria-label={t('common.close', 'Close')}
        >
          <Close fontSize="small" />
        </IconButton>
      )}
    </Box>
  )
}
