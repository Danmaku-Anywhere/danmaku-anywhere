export interface PermissionsApi {
  contains(permissions: chrome.permissions.Permissions): Promise<boolean>
}
