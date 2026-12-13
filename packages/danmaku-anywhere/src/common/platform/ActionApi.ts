export interface ActionApi {
  setIcon(details: chrome.action.TabIconDetails): Promise<void>
  setBadgeText(details: chrome.action.BadgeTextDetails): Promise<void>
  setBadgeBackgroundColor(
    details: chrome.action.BadgeColorDetails
  ): Promise<void>
}

export const ActionApiSymbol = Symbol.for('ActionApi')
