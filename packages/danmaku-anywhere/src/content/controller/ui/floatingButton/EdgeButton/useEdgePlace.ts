import { useState } from 'react'
import { z } from 'zod'
import { LocalStorageService } from '@/common/storage/LocalStorageService'

const edgePlaceSchema = z.object({
  side: z.enum(['left', 'right']),
  // The button's center as a fraction of the viewport height.
  y: z.number().min(0).max(1),
})

export type EdgePlace = z.infer<typeof edgePlaceSchema>
export type EdgeSide = EdgePlace['side']

const DEFAULT_PLACE: EdgePlace = { side: 'left', y: 0.8 }

const storage = new LocalStorageService<unknown>('fabEdge')

function readPlace(): EdgePlace {
  const parsed = edgePlaceSchema.safeParse(storage.read())
  return parsed.success ? parsed.data : DEFAULT_PLACE
}

export function useEdgePlace() {
  const [place, setPlace] = useState(readPlace)

  function movePlace(side: EdgeSide, y: number) {
    // A drag can end above or below the viewport.
    const next = { side, y: Math.min(Math.max(y, 0), 1) }
    setPlace(next)
    storage.write(next)
  }

  return { place, movePlace }
}
