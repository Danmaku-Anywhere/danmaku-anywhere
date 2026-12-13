import type { AlarmListener, AlarmsApi } from '@/common/platform/AlarmsApi'
import { createFakeEvent, type FakeEvent } from '@/standalone/fakeEvent'

export interface FakeAlarmsApi extends AlarmsApi {
  alarms: Map<string, chrome.alarms.Alarm>
  onAlarm: FakeEvent<AlarmListener>
  fire(name: string): Promise<void>
}

export function createFakeAlarmsApi(): FakeAlarmsApi {
  const alarms = new Map<string, chrome.alarms.Alarm>()
  const onAlarm = createFakeEvent<AlarmListener>()

  return {
    alarms,
    onAlarm,
    get: async (name) => alarms.get(name),
    create: async (name, alarmInfo) => {
      alarms.set(name, {
        name,
        scheduledTime: alarmInfo.when ?? Date.now(),
        periodInMinutes: alarmInfo.periodInMinutes,
        persistAcrossSessions: true,
      })
    },
    clear: async (name) => alarms.delete(name),
    fire: async (name) => {
      await onAlarm.dispatch({
        name,
        scheduledTime: Date.now(),
        persistAcrossSessions: true,
      })
    },
  }
}
