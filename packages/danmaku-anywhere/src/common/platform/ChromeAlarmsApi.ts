import { injectable } from 'inversify'
import type { AlarmsApi } from './AlarmsApi'

@injectable('Singleton')
export class ChromeAlarmsApi implements AlarmsApi {
  get(name: string) {
    return chrome.alarms.get(name)
  }

  create(name: string, alarmInfo: chrome.alarms.AlarmCreateInfo) {
    return chrome.alarms.create(name, alarmInfo)
  }

  clear(name: string) {
    return chrome.alarms.clear(name)
  }

  get onAlarm() {
    return chrome.alarms.onAlarm
  }
}
