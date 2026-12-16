import { Movie, Settings, SmartToy } from '@mui/icons-material'
import {
  Box,
  Button,
  Stack,
  Step,
  StepContent,
  StepLabel,
  Stepper,
  Typography,
} from '@mui/material'
import { type ReactNode, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { aiProviderDisplayName } from '@/common/options/aiProviderConfig/aiProviderDisplayName'
import { useAiProviderConfig } from '@/common/options/aiProviderConfig/useAiProviderConfig'
import { useImportShareCodeDialog } from '@/common/options/combinedPolicy/useImportShareCodeDialog'
import { isConfigPermissive } from '@/common/options/mountConfig/isPermissive'
import { useActiveConfig } from '@/content/controller/common/context/useActiveConfig'
import { useActiveIntegration } from '@/content/controller/common/context/useActiveIntegration'
import { useStore } from '@/content/controller/store/store'
import { MatchingTrace } from './MatchingTrace'

interface StepData {
  label: string
  icon: () => ReactNode
  completed: boolean
  error: boolean
  description?: string | false
  renderContent?: () => ReactNode
}

function getActiveStep(steps: StepData[]) {
  let activeStep = 0
  for (let i = 0; i < steps.length; i++) {
    if (steps[i].completed) {
      activeStep = i + 1
    } else {
      break
    }
  }
  return activeStep
}

export const MatchingSteps = () => {
  const { t } = useTranslation()
  const activeConfig = useActiveConfig()
  const hasVideo = useStore((s) => s.frame.activeFrame?.hasVideo ?? false)
  const { toggleEditor, toggleAiEditor } = useStore.use.integrationForm()
  const { active } = useStore.use.integration()
  const activeIntegration = useActiveIntegration()
  const openImportDialog = useImportShareCodeDialog({
    type: 'integration',
    configId: activeConfig.id,
  })
  const { getProviderById } = useAiProviderConfig()

  const steps = useMemo<StepData[]>(() => {
    const isPermissive = isConfigPermissive(activeConfig)
    const isAiMode = activeConfig.mode === 'ai'

    const checkIntegrationStep = {
      label: t('integration.steps.configAvailable', 'Automation Set Up'),
      icon: () => <Settings />,
      completed: !!activeIntegration,
      error: !activeIntegration,
      description: activeIntegration
        ? t('integration.steps.configAvailablePass', 'Automation is set up')
        : t(
            'integration.steps.configAvailableFail',
            'Integration is not configured.'
          ),
      renderContent: () => {
        if (activeIntegration) {
          return (
            <Button
              variant="contained"
              size="small"
              onClick={() => toggleEditor(true)}
              sx={{ mt: 1 }}
              fullWidth
            >
              {t('integration.editConfig', 'Edit Automation')}
            </Button>
          )
        }
        return (
          <Stack
            direction="row"
            spacing={1}
            sx={{
              alignItems: 'center',
              mt: 1,
            }}
          >
            <Button
              variant="contained"
              size="small"
              onClick={() => toggleEditor(true)}
            >
              {t('integration.createConfig', 'Set Up Automation')}
            </Button>
            <Typography
              variant="body2"
              color="textSecondary"
              sx={{
                fontSize: 'small',
              }}
            >
              {t('mountPage.or', 'or')}
            </Typography>
            <Button
              variant="contained"
              size="small"
              onClick={() => openImportDialog()}
            >
              {t('configPage.importShareCode', 'Import Share Code')}
            </Button>
          </Stack>
        )
      },
    }

    const checkAiStep = {
      label: t('integration.steps.enableAi', 'Enable AI'),
      icon: () => <SmartToy />,
      completed: isAiMode,
      error: !isAiMode,
      description: t('integration.steps.enableAiPass', 'AI is enabled'),
      renderContent: () => {
        if (isAiMode) {
          const aiConfig = activeConfig.ai

          if (!aiConfig) {
            return null
          }

          const provider = getProviderById(aiConfig.providerId)

          return (
            <>
              <Typography variant="subtitle2">
                {provider ? aiProviderDisplayName(provider) : null}
              </Typography>
              <Button
                variant="contained"
                size="small"
                onClick={() => toggleAiEditor(true)}
                sx={{ mt: 1 }}
                fullWidth
              >
                {t('ai.configure', 'Configure AI')}
              </Button>
            </>
          )
        }
        return null
      },
    }

    const configPermissiveStep = {
      label: t(
        'integration.steps.checkMountConfigPermissive',
        'Check URL Pattern'
      ),
      icon: () => <SmartToy />,
      completed: !isPermissive,
      error: isPermissive,
      description:
        isPermissive &&
        t(
          'integration.steps.checkMountConfigPermissiveFail',
          'The URL pattern is too broad. Narrow it down to the video pages.'
        ),
    }

    const checkVideoStep = {
      label: t('integration.steps.checkVideo', 'Check Video'),
      icon: () => <Movie />,
      completed: hasVideo,
      error: !hasVideo,
      description: hasVideo
        ? t('integration.steps.checkVideoPass', 'Video is detected')
        : t('integration.steps.checkVideoFail', 'Video is not detected'),
    }

    const integrationEnabledStep = {
      label: t(
        'integration.steps.integrationEnabled',
        'Automatic Mode Enabled'
      ),
      icon: () => <SmartToy />,
      completed: !!active,
      error: !active,
      description: active
        ? t(
            'integration.steps.integrationEnabledPass',
            'Automatic mode is enabled'
          )
        : t(
            'integration.steps.integrationEnabledFail',
            'Automatic mode is disabled'
          ),
    }

    if (isAiMode) {
      return [
        checkAiStep,
        configPermissiveStep,
        checkVideoStep,
        integrationEnabledStep,
      ]
    }

    return [checkIntegrationStep, checkVideoStep, integrationEnabledStep]
  }, [t, activeIntegration, hasVideo, activeConfig, active])

  const activeStep = getActiveStep(steps)

  return (
    <Box>
      <Stepper activeStep={activeStep} orientation="vertical">
        {steps.map((step, i) => (
          <Step key={step.label} expanded={i <= activeStep}>
            <StepLabel error={step.error && i <= activeStep}>
              {step.label}
            </StepLabel>
            <StepContent>
              <Typography
                variant="body2"
                sx={{
                  color: 'text.secondary',
                }}
              >
                {step.description}
              </Typography>
              {step.renderContent?.()}
            </StepContent>
          </Step>
        ))}
      </Stepper>
      {activeStep === steps.length && <MatchingTrace />}
    </Box>
  )
}
