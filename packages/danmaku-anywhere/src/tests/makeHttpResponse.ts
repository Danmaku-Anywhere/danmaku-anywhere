import type { FetchLike } from '@danmaku-anywhere/dango'

type HttpResponse = Awaited<ReturnType<FetchLike>>

export function makeHttpResponse(
  status: number,
  headers: Record<string, string> = {}
): HttpResponse {
  return {
    status,
    text: async () => '',
    bytes: async () => new Uint8Array(),
    headers: new Map(Object.entries(headers)),
  }
}
