export interface I18nApi {
  getMessage(messageName: string, substitutions?: string | string[]): string
}
