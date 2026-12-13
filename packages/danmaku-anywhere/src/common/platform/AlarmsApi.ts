import type { PlatformEvent } from './PlatformEvent'

export type AlarmListener = (alarm: chrome.alarms.Alarm) => void

export interface AlarmsApi {
  get(name: string): Promise<chrome.alarms.Alarm | undefined>
  create(name: string, alarmInfo: chrome.alarms.AlarmCreateInfo): Promise<void>
  clear(name: string): Promise<boolean>
  readonly onAlarm: PlatformEvent<AlarmListener>
}

export const AlarmsApiSymbol = Symbol.for('AlarmsApi')
