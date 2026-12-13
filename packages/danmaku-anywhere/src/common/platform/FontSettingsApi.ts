export interface FontSettingsApi {
  getFontList(): Promise<chrome.fontSettings.FontName[]>
}

export const FontSettingsApiSymbol = Symbol.for('FontSettingsApi')
