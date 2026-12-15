export type ContextRole = 'background' | 'content' | 'popup'

type RequestKind = 'message' | 'storage' | 'tabs' | 'devApi'

interface BusRequest {
  type: 'request'
  id: string
  from: ContextRole
  to: ContextRole
  kind: RequestKind
  payload: unknown
  raw?: boolean
}

interface BusResponse {
  type: 'response'
  id: string
  to: ContextRole
  ok: boolean
  value?: unknown
  error?: string
  errorName?: string
  raw?: boolean
}

interface BusEvent {
  type: 'event'
  from: ContextRole
  name: string
  payload: unknown
}

type BusMessage = BusRequest | BusResponse | BusEvent

interface RequestOptions {
  timeoutMs?: number
  // Skips the JSON round trip that emulates chrome messaging, so the payload
  // and reply keep undefined fields, Dates and the like.
  raw?: boolean
}

type RequestHandler = (payload: unknown, from: ContextRole) => Promise<unknown>
type EventHandler = (payload: unknown, from: ContextRole) => void

const CHANNEL_PREFIX = 'danmaku-anywhere-standalone:'
const DEFAULT_TIMEOUT_MS = 30_000

export class NoReceiverError extends Error {
  constructor() {
    super('Could not establish connection. Receiving end does not exist.')
  }
}

export class StandaloneBus {
  private readonly channel: BroadcastChannel
  private readonly pending = new Map<
    string,
    { resolve: (value: unknown) => void; reject: (error: Error) => void }
  >()
  private readonly handlers = new Map<RequestKind, RequestHandler>()
  private readonly eventHandlers = new Map<string, Set<EventHandler>>()

  // Every preview tab runs its own background worker, so the channel is
  // scoped to the tab's session or two open tabs would answer each other.
  constructor(
    readonly role: ContextRole,
    sessionId: string
  ) {
    this.channel = new BroadcastChannel(`${CHANNEL_PREFIX}${sessionId}`)
    this.channel.addEventListener('message', (event) => {
      this.receive(event.data as BusMessage)
    })
  }

  handle(kind: RequestKind, handler: RequestHandler) {
    this.handlers.set(kind, handler)
  }

  on(name: string, handler: EventHandler) {
    const set = this.eventHandlers.get(name) ?? new Set()
    set.add(handler)
    this.eventHandlers.set(name, set)
  }

  emit(name: string, payload: unknown) {
    this.post({ type: 'event', from: this.role, name, payload })
  }

  request(
    to: ContextRole,
    kind: RequestKind,
    payload: unknown,
    { timeoutMs = DEFAULT_TIMEOUT_MS, raw = false }: RequestOptions = {}
  ): Promise<unknown> {
    const id = crypto.randomUUID()
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id)
        reject(new NoReceiverError())
      }, timeoutMs)
      this.pending.set(id, {
        resolve: (value) => {
          clearTimeout(timer)
          resolve(value)
        },
        reject: (error) => {
          clearTimeout(timer)
          reject(error)
        },
      })
      this.post({
        type: 'request',
        id,
        from: this.role,
        to,
        kind,
        payload,
        raw,
      })
    })
  }

  private post(message: BusMessage) {
    if (message.type !== 'event' && message.raw) {
      this.channel.postMessage(message)
      return
    }
    // chrome.runtime messaging serializes to JSON, so values such as Dates and
    // class instances arrive the same way they would in the extension.
    this.channel.postMessage(JSON.parse(JSON.stringify(message)))
  }

  private receive(message: BusMessage) {
    if (message.type === 'response') {
      if (message.to !== this.role) {
        return
      }
      const pending = this.pending.get(message.id)
      if (!pending) {
        return
      }
      this.pending.delete(message.id)
      if (message.ok) {
        pending.resolve(message.value)
        return
      }
      if (message.error === new NoReceiverError().message) {
        pending.reject(new NoReceiverError())
        return
      }
      const error = new Error(message.error)
      if (message.errorName) {
        error.name = message.errorName
      }
      pending.reject(error)
      return
    }

    if (message.type === 'event') {
      this.eventHandlers
        .get(message.name)
        ?.forEach((handler) => handler(message.payload, message.from))
      return
    }

    if (message.to !== this.role) {
      return
    }
    const handler = this.handlers.get(message.kind)
    if (!handler) {
      this.respond(message, false, undefined, new NoReceiverError().message)
      return
    }
    handler(message.payload, message.from).then(
      (value) => this.respond(message, true, value),
      (error: unknown) => this.respondError(message, error)
    )
  }

  private respondError(request: BusRequest, error: unknown) {
    if (error instanceof Error) {
      this.respond(request, false, undefined, error.message, error.name)
      return
    }
    this.respond(request, false, undefined, String(error))
  }

  private respond(
    request: BusRequest,
    ok: boolean,
    value?: unknown,
    error?: string,
    errorName?: string
  ) {
    const response: BusResponse = {
      type: 'response',
      id: request.id,
      to: request.from,
      ok,
      value,
      error,
      errorName,
      raw: request.raw,
    }
    try {
      this.post(response)
    } catch (postError) {
      if (!ok) {
        throw postError
      }
      // The reply could not be serialized; without this the caller would only
      // see a timeout.
      this.respondError(request, postError)
    }
  }
}
