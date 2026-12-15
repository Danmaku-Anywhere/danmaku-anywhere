import { describe, expect, it } from 'vitest'
import { buildRegistry, defineMethod, DevApiError } from '../devApi/registry'
import { StandaloneBus } from './bus'
import { createDevApiForwarder, serveDevApi } from './devApiForwarder'

/**
 * A script on the preview page calls __da the way it would in the service
 * worker, and the call runs on the worker's registry over the bus. Arguments
 * and results arrive as they were sent (undefined fields, Dates), describe()
 * and errors come back with the error's name, a result that cannot be sent
 * fails at once instead of timing out, and probing keys such as `then` stay
 * undefined so the forwarder can be awaited or logged.
 */

function setup() {
  const sessionId = crypto.randomUUID()
  const registry = buildRegistry(
    [
      {
        name: 'episode',
        methods: [
          defineMethod({
            name: 'echo',
            kind: 'write',
            handler: (...args: unknown[]) => ({
              args,
              undefinedAt: args.flatMap((arg, i) =>
                arg === undefined ? [i] : []
              ),
            }),
          }),
          defineMethod({
            name: 'fail',
            kind: 'read',
            handler: () => {
              throw new DevApiError('nope')
            },
          }),
          defineMethod({
            name: 'unsendable',
            kind: 'read',
            handler: () => ({ callback: () => undefined }),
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
      echo: (
        ...args: unknown[]
      ) => Promise<{ args: unknown[]; undefinedAt: number[] }>
      fail: () => Promise<unknown>
      unsendable: () => Promise<unknown>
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

    await expect(da.episode.echo('Dense', 3)).resolves.toEqual({
      args: ['Dense', 3],
      undefinedAt: [],
    })
    await expect(da.describe()).resolves.toEqual([
      expect.objectContaining({ name: 'episode' }),
    ])
  })

  it('keeps undefined arguments, undefined fields and Dates as sent', async () => {
    const da = setup()
    const when = new Date('2026-12-01T00:00:00Z')

    const { args, undefinedAt } = await da.episode.echo(
      'text',
      undefined,
      { imageUrl: undefined, timeUpdated: when },
      null
    )

    expect(undefinedAt).toEqual([1])
    expect(args[2]).toHaveProperty('imageUrl', undefined)
    expect(args[2]).toHaveProperty('timeUpdated', when)
    expect(args[3]).toBeNull()
  })

  it('brings back the error a method throws, with its name', async () => {
    const da = setup()

    await expect(da.episode.fail()).rejects.toMatchObject({
      name: 'DevApiError',
      message: 'nope',
    })
  })

  it('fails at once when the result cannot be sent back', async () => {
    const da = setup()

    await expect(da.episode.unsendable()).rejects.toMatchObject({
      name: 'DataCloneError',
    })
  })

  it('leaves probing keys undefined', () => {
    const da = setup()

    expect(da.then).toBeUndefined()
    expect(da.episode.then).toBeUndefined()
  })
})
