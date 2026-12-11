import { z } from 'zod'

export const RESTORE_MAX_IDLE_MS = 2 * 60 * 1000

const popupSnapshotSchema = z.object({
  path: z.string(),
  lastSeenAt: z.number(),
  search: z
    .object({
      keyword: z.string(),
      providerId: z.string().optional(),
    })
    .optional(),
  scroll: z.record(z.string(), z.number()).optional(),
})

export type PopupSnapshot = z.infer<typeof popupSnapshotSchema>

// Returns what the popup left behind when it closed, or null when there is
// nothing usable or it closed too long ago to pick up from.
export function readPopupSnapshot(
  value: unknown,
  now: number
): PopupSnapshot | null {
  const result = popupSnapshotSchema.safeParse(value)
  if (!result.success) {
    return null
  }
  if (now - result.data.lastSeenAt > RESTORE_MAX_IDLE_MS) {
    return null
  }
  return result.data
}
