import { describe, expect, it, vi } from 'vitest'
import { UpgradeFailureBadge } from '@/background/syncOptions/UpgradeFailureBadge'
import type { FakeActionApi } from '@/tests/platform/createFakeActionApi'
import { installFakePlatform } from '@/tests/platform/createFakePlatform'
import { IconService } from './IconService'

vi.mock('@/common/utils/utils', async (importOriginal) => {
  return {
    ...(await importOriginal<object>()),
    isServiceWorker: () => true,
  }
})

const mountedIcon = vi.hoisted(() => {
  return { 16: { tag: 'dot-16' }, 32: { tag: 'dot-32' } }
})

vi.mock('@/background/services/mountedIcon', () => {
  return { drawMountedIcon: vi.fn(async () => mountedIcon) }
})

function createService() {
  const { action } = installFakePlatform()
  const service = new IconService(new UpgradeFailureBadge())
  return { action, service }
}

function badgesOn(action: FakeActionApi, tabId: number) {
  return action.badgeHistory
    .filter(({ target }) => target === tabId)
    .map(({ text }) => text)
}

function iconsOn(action: FakeActionApi, tabId: number) {
  return action.icons
    .filter(({ target }) => target === tabId)
    .map(({ icon }) => icon)
}

describe('IconService', () => {
  it('marks a tab with mounted danmaku by the dotted icon and no badge', async () => {
    const { action, service } = createService()

    await service.setActive(7)

    expect(badgesOn(action, 7)).toEqual([''])
    expect(iconsOn(action, 7)).toEqual([mountedIcon])
  })

  it('puts the plain icon back when the tab goes back to normal', async () => {
    const { action, service } = createService()

    await service.setActive(7)
    await service.setNormal(7)

    expect(iconsOn(action, 7)).toEqual([mountedIcon, 'normal_32.png'])
  })
})
