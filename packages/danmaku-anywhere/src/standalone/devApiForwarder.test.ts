import { describe, expect, it } from 'vitest'
import { buildRegistry, defineMethod } from '../devApi/registry'
import { StandaloneBus } from './bus'
import { createDevApiForwarder, serveDevApi } from './devApiForwarder'

/**
 * A script on the preview page calls __da the way it would in the service
 * worker, and the call runs on the worker's registry over the bus: results,
 * describe() and errors come back, an undefined argument still means the
 * default, and probing keys such as `then` stay undefined so the forwarder can
 * be awaited or logged.
 */

function setup() {
  const sessionId = crypto.randomUUID()
  const registry = buildRegistry(
    [
      {
        name: 'episode',
        methods: [
          defineMethod({
            name: 'add',
            kind: 'write',
            handler: (title: string, count: number) => ({ title, count }),
          }),
          defineMethod({
            name: 'args',
            kind: 'read',
            handler: (...args: unknown[]) => args.map((arg) => typeof arg),
          }),
          defineMethod({
            name: 'fail',
            kind: 'read',
            handler: () => {
              throw new Error('nope')
            },
          }),
        ],
      },
    ],
    { env: 'dev' }
  )
  serveDevApi(new StandaloneBus('background', sessionId), registry)
  type Forwarded = {
    describe: () => Promise<{ name: string }[]>
    episode: {
      add: (title: string, count: number) => Promise<unknown>
      args: (...args: unknown[]) => Promise<string[]>
      fail: () => Promise<unknown>
      then?: unknown
    }
    then?: unknown
  }
  return createDevApiForwarder(
    new StandaloneBus('content', sessionId)
  ) as Forwarded
}

describe('createDevApiForwarder', () => {
  it('runs a page call on the background registry', async () => {
    const da = setup()

    await expect(da.episode.add('Dense', 3)).resolves.toEqual({
      title: 'Dense',
      count: 3,
    })
    await expect(da.describe()).resolves.toEqual([
      expect.objectContaining({ name: 'episode' }),
    ])
  })

  it('passes an undefined argument as undefined, not null', async () => {
    const da = setup()

    await expect(da.episode.args('text', undefined, 4000)).resolves.toEqual([
      'string',
      'undefined',
      'number',
    ])
  })

  it('brings back the error a method throws', async () => {
    const da = setup()

    await expect(da.episode.fail()).rejects.toThrow('nope')
  })

  it('leaves probing keys undefined', () => {
    const da = setup()

    expect(da.then).toBeUndefined()
    expect(da.episode.then).toBeUndefined()
  })
})
