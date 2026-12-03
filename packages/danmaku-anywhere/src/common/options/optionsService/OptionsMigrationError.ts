// Stored data that a migration step cannot handle. The upgrade fails with it
// and leaves the store as it was, for the user to retry or reset.
export class OptionsMigrationError extends Error {
  override readonly name = 'OptionsMigrationError'

  constructor(
    readonly store: string,
    reason: string,
    options?: ErrorOptions
  ) {
    super(`${store}: ${reason}`, options)
  }
}
