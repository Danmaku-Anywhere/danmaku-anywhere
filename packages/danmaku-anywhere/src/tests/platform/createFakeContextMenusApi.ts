import type {
  ContextMenuClickListener,
  ContextMenusApi,
} from '@/common/platform/ContextMenusApi'
import { createFakeEvent, type FakeEvent } from '@/standalone/fakeEvent'

export interface FakeContextMenusApi extends ContextMenusApi {
  items: Map<string | number, chrome.contextMenus.CreateProperties>
  onClicked: FakeEvent<ContextMenuClickListener>
}

export function createFakeContextMenusApi(): FakeContextMenusApi {
  const items = new Map<string | number, chrome.contextMenus.CreateProperties>()
  return {
    items,
    create: (createProperties) => {
      const id = createProperties.id ?? items.size + 1
      if (items.has(id)) {
        throw new Error(`Cannot create item with duplicate id ${id}`)
      }
      items.set(id, createProperties)
      return id
    },
    remove: async (menuItemId) => {
      if (!items.delete(menuItemId)) {
        throw new Error(`Cannot find menu item with id ${menuItemId}`)
      }
    },
    onClicked: createFakeEvent(),
  }
}
