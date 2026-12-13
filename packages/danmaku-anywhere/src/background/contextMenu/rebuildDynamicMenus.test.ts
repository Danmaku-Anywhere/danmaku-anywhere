import { describe, expect, it } from 'vitest'
import type { MountConfig } from '@/common/options/mountConfig/schema'
import { createFakeContextMenusApi } from '@/tests/platform/createFakeContextMenusApi'
import { createFakeTab } from '@/tests/platform/createFakeTab'
import { createFakeTabsApi } from '@/tests/platform/createFakeTabsApi'
import { ContextMenuId } from './contextMenuId'
import { rebuildDynamicMenus } from './rebuildDynamicMenus'

/**
 * The "Enable on this site" checkbox is redrawn for the active tab of the
 * focused window. Asserts it is checked only when that tab's site has an
 * enabled config, ignoring the active tab of another window, and that
 * redrawing replaces the item rather than creating a duplicate.
 */

function config(enabled: boolean, pattern: string): MountConfig {
  return {
    id: pattern,
    enabled,
    patterns: [pattern],
    name: pattern,
  } as MountConfig
}

function setup(configs: MountConfig[]) {
  const tabs = createFakeTabsApi([
    createFakeTab({
      id: 2,
      windowId: 2,
      url: 'https://other.example/watch',
      active: true,
    }),
    createFakeTab({ id: 1, url: 'https://video.example/watch', active: true }),
  ])
  const contextMenus = createFakeContextMenusApi()
  const deps = {
    mountConfigService: { getAll: async () => configs },
    tabs,
    contextMenus,
    i18n: { getMessage: (name: string) => `[${name}]` },
  }
  return { deps, contextMenus }
}

function toggleItem(
  contextMenus: ReturnType<typeof createFakeContextMenusApi>
) {
  return contextMenus.items.get(ContextMenuId.TOGGLE_SITE)
}

describe('rebuildDynamicMenus', () => {
  it('checks the toggle for an enabled site in the focused window', async () => {
    const { deps, contextMenus } = setup([
      config(true, 'https://video.example/*'),
    ])

    await rebuildDynamicMenus(deps)

    expect(toggleItem(contextMenus)).toMatchObject({
      checked: true,
      title: '[menuEnableOnSite]',
    })
  })

  it('ignores the active tab of another window', async () => {
    const { deps, contextMenus } = setup([
      config(true, 'https://other.example/*'),
    ])

    await rebuildDynamicMenus(deps)

    expect(toggleItem(contextMenus)?.checked).toBe(false)
  })

  it('replaces the toggle when redrawn', async () => {
    const { deps, contextMenus } = setup([])

    await rebuildDynamicMenus(deps)
    await rebuildDynamicMenus(deps)

    expect([...contextMenus.items.keys()]).toEqual([ContextMenuId.TOGGLE_SITE])
  })
})
