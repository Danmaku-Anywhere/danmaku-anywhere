import type { ModelEntry } from '@/common/models/schema'
import type { Size } from './maskGeometry'

export type { Size }

export interface SegmentationResult {
  // Per-pixel mask in the segmenter's own grid (row-major): 0 = person (hidden),
  // non-zero = background (shown).
  category: Uint8Array
  maskSize: Size
}

export interface SegmentOptions {
  // Person-confidence cutoff [0,1] applied where confidence data is available.
  threshold?: number
}

/**
 * A source of per-frame segmentation masks. The implementation decides where
 * inference runs (a MediaPipe extension-iframe, or a deterministic mock).
 * `segment` takes ownership of the passed ImageBitmap (it may transfer or close
 * it), so callers must not use the bitmap afterwards.
 */
export interface MaskProvider {
  init(): Promise<void>
  segment(
    frame: ImageBitmap,
    options?: SegmentOptions
  ): Promise<SegmentationResult | null>
  dispose?(): void
  // Reports download progress while init() fetches a hosted model (only fires on
  // a cache miss). `total` is null when the server omits Content-Length.
  onDownloadProgress?: (loaded: number, total: number | null) => void
}

// Separate reasons because the user-facing remedy differs.
export type OcclusionStatusReason =
  | 'downloading'
  | 'init'
  | 'taint'
  | 'drm'
  | 'unreadable'
  | 'webgpu'
  | 'segment'
  | 'unavailable'

export interface OcclusionStatus {
  reason: OcclusionStatusReason
  message: string
}

export interface OcclusionStats {
  running: boolean
  fps: number | null
  lastError: string | null
  debugOverlay: boolean
}

export interface OcclusionConfig {
  descriptor: ModelEntry
  captureSize: number
  // The anime model is distortion-sensitive; the people segmenter is not.
  capturePreserveAspect: boolean
  minIntervalMs: number
  outputMaxSide: number
  threshold: number
  edgeSoftness: number
  debug: boolean
  applyMask: (url?: string) => void
  onStatus?: (status: OcclusionStatus) => void
  onRunningChange?: (running: boolean) => void
  // Fires once the first mask is applied: "starting" versus "on".
  onActive?: () => void
}
