export interface ManagementApi {
  getSelf(): Promise<chrome.management.ExtensionInfo>
}
