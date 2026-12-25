import { useEffect, useRef } from 'react'
import { useEnvironmentContext } from '@/common/environment/context'
import { useExtensionOptions } from '@/common/options/extensionOptions/useExtensionOptions'
import {
  createTrackingService,
  getTrackingService,
} from '@/common/telemetry/getTrackingService'
import type { TrackingService } from './TrackingService'

export const useSetupTracking = () => {
  const { data } = useExtensionOptions()
  const { environment, type } = useEnvironmentContext()
  const trackingServiceRef = useRef<TrackingService>(
    createTrackingService(environment, type)
  )

  useEffect(() => {
    if (!data.enableAnalytics) {
      return
    }
    getTrackingService().init()
    return () => getTrackingService().stop()
  }, [data.enableAnalytics])

  useEffect(() => {
    if (data.enableAnalytics && data.id) {
      getTrackingService().identify(data.id)
    }
  }, [data.enableAnalytics, data.id])

  return trackingServiceRef.current
}
