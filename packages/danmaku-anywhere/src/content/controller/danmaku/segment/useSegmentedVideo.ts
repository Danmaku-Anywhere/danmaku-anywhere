import { useEventCallback } from '@mui/material'
import { sendSegmentUpdate } from '@/content/controller/common/danmakuCommands'
import { useStore } from '@/content/controller/store/store'
import { finishVideo, loadVideo, moveStart, stepOverlap } from './segmentTrack'

/** Follows the videos of an episode while segment mode is on. */
export function useSegmentedVideo() {
  const handleVideoLoaded = useEventCallback(
    (frameId: number, durationSec: number) => {
      // On a new page the video can load before its frame becomes the active one.
      const { activeFrame } = useStore.getState().frame
      if (!activeFrame || activeFrame.frameId === frameId) {
        sendSegmentUpdate((track) => loadVideo(track, durationSec))
      }
    }
  )

  const handleVideoFinished = useEventCallback(
    (frameId: number, durationSec: number | null) => {
      const { mountedFrameId, updateSegments } = useStore.getState().danmaku
      if (frameId === mountedFrameId) {
        updateSegments((track) => finishVideo(track, durationSec))
      }
    }
  )

  // Nothing is sent back: the player already shows the edit, and an answer
  // could undo a newer one.
  const handleSegmentEdited = useEventCallback((startSec: number | null) => {
    const { setSegmented, updateSegments } = useStore.getState().danmaku
    setSegmented(startSec !== null)
    if (startSec !== null) {
      updateSegments((track) => moveStart(track, startSec))
    }
  })

  const handleOverlapStep = useEventCallback((stepSec: number) => {
    sendSegmentUpdate((track) => stepOverlap(track, stepSec))
  })

  return {
    handleVideoLoaded,
    handleVideoFinished,
    handleSegmentEdited,
    handleOverlapStep,
  }
}
