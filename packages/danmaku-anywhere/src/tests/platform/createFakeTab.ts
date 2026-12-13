export function createFakeTab(
  fields: Partial<chrome.tabs.Tab> & { id: number }
): chrome.tabs.Tab {
  return {
    index: fields.id,
    windowId: 1,
    groupId: -1,
    pinned: false,
    highlighted: false,
    active: false,
    frozen: false,
    incognito: false,
    selected: false,
    discarded: false,
    autoDiscardable: true,
    lastAccessed: 0,
    ...fields,
  }
}
