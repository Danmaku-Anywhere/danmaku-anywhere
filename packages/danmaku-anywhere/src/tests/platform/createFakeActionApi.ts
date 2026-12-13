import type { ActionApi } from '@/common/platform/ActionApi'

type BadgeTarget = number | 'global'

export interface FakeActionApi extends ActionApi {
  badgeText: Map<BadgeTarget, string>
  badgeHistory: { target: BadgeTarget; text: string }[]
  badgeColor?: chrome.action.BadgeColorDetails['color']
  icons: { target: BadgeTarget; icon: unknown }[]
}

export function createFakeActionApi(): FakeActionApi {
  const fake: FakeActionApi = {
    badgeText: new Map(),
    badgeHistory: [],
    icons: [],
    setBadgeText: async ({ text, tabId }) => {
      const target = tabId ?? 'global'
      fake.badgeText.set(target, text ?? '')
      fake.badgeHistory.push({ target, text: text ?? '' })
    },
    setBadgeBackgroundColor: async ({ color }) => {
      fake.badgeColor = color
    },
    setIcon: async ({ path, imageData, tabId }) => {
      fake.icons.push({ target: tabId ?? 'global', icon: path ?? imageData })
    },
  }
  return fake
}
