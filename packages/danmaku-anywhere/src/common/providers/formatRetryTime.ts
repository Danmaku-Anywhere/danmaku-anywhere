import { i18n } from '@/common/localization/i18n'

/** The clock time, with the date when it is not today. */
export function formatRetryTime(retryAt: number): string {
  const date = new Date(retryAt)
  const isToday = date.toDateString() === new Date().toDateString()
  return new Intl.DateTimeFormat(i18n.language, {
    month: isToday ? undefined : 'short',
    day: isToday ? undefined : 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}
