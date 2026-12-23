import { useEventCallback } from '@mui/material'
import { useProviderConfig } from '@/common/options/providerConfig/useProviderConfig'
import {
  type DescribeOptions,
  describeOutcome,
} from '@/content/controller/common/describeOutcome'
import type { EpisodeOutcome } from '@/content/controller/common/outcomes'

export function useDescribeOutcome() {
  const { configs } = useProviderConfig()

  return useEventCallback(
    (outcome: EpisodeOutcome, options: DescribeOptions = {}) => {
      return describeOutcome(outcome, options, configs)
    }
  )
}
