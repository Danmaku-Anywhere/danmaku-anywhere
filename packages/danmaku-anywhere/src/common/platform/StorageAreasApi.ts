export interface StorageAreasApi {
  readonly local?: chrome.storage.StorageArea
  readonly sync?: chrome.storage.StorageArea
  readonly session?: chrome.storage.StorageArea
}

export const StorageAreasApiSymbol = Symbol.for('StorageAreasApi')
