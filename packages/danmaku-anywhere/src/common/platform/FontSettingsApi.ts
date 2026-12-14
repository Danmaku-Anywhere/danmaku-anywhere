export interface FontSettingsApi {
  getFontList(): Promise<chrome.fontSettings.FontName[]>
}
