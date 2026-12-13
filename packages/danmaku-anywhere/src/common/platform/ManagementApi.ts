export interface ManagementApi {
  getSelf(): Promise<chrome.management.ExtensionInfo>
}

export const ManagementApiSymbol = Symbol.for('ManagementApi')
