import { describe, expect, it } from 'vitest'
import { Logger } from '@/common/Logger'
import { migrateOptions } from './migrationOptions'
import type { Options, UpgradeContext, Version } from './types'

const context: UpgradeContext = {
  stores: {},
  defer: () => {},
  retire: () => {},
}

const createOptions = <T>(data: T, version: number): Options<T> => ({
  data,
  version,
})

describe('migrateOptions', () => {
  const logger = Logger

  it('should not upgrade if already at latest version', () => {
    const options = createOptions({ foo: 'bar' }, 2)

    const versions: Version[] = [
      { version: 1, upgrade: (d) => d },
      { version: 2, upgrade: (d) => d },
    ]

    const result = migrateOptions(options, versions, logger, context)

    expect(result).toEqual(options)
  })

  it('should upgrade through multiple versions', () => {
    const options = createOptions({ foo: 'bar' }, 0)
    const versions: Version[] = [
      { version: 1, upgrade: (d: any) => ({ ...d, bar: 'baz' }) },
      { version: 2, upgrade: (d: any) => ({ ...d, baz: 'qux' }) },
    ]

    const result = migrateOptions(options, versions, logger, context)

    expect(result).toEqual(
      createOptions({ foo: 'bar', bar: 'baz', baz: 'qux' }, 2)
    )
  })

  it('should handle partial upgrades', () => {
    const options = createOptions({ foo: 'bar' }, 1)
    const versions: Version[] = [
      { version: 1, upgrade: (d: any) => d }, // No change in version 1
      { version: 2, upgrade: (d: any) => ({ ...d, bar: 'baz' }) },
    ]

    const result = migrateOptions(options, versions, logger, context)

    expect(result).toEqual(createOptions({ foo: 'bar', bar: 'baz' }, 2))
  })
})
