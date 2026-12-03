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
