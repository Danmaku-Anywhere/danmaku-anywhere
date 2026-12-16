import { describe, expect, it, vi } from 'vitest'
import { DanmakuMountError, describeMountError } from './mountError'

vi.mock('@/common/localization/i18n', () => ({
  i18n: {
    language: 'en',
    t: (key: string, _default: string, params?: Record<string, unknown>) => {
      return params ? `${key} ${JSON.stringify(params)}` : key
    },
  },
}))

/**
 * A failed mount in the in-page controller shows a translated toast instead of
 * the English message the error carries for the log, with a translated reason
 * per failure. The mocked i18n renders the key followed by its parameters.
 */

describe('describeMountError', () => {
  it.each([
    ['noActiveFrame', 'integration.steps.checkVideoFail'],
    ['mountFailed', 'error.unknown'],
  ] as const)('translates a %s error with its reason', (problem, reasonKey) => {
    const message = describeMountError(
      new DanmakuMountError(problem, 'raw message')
    )

    expect(message).toBe(
      `danmaku.alert.mountError ${JSON.stringify({ message: reasonKey })}`
    )
  })

  it('keeps the message of an unrelated error', () => {
    expect(describeMountError(new Error('boom'))).toBe('boom')
  })
})
