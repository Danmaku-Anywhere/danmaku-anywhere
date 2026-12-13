import { inject, injectable } from 'inversify'
import { alarmKeys } from '@/common/alarms/constants'
import { type ILogger, LoggerSymbol } from '@/common/Logger'
import { type AlarmsApi, AlarmsApiSymbol } from '@/common/platform/AlarmsApi'
import {
  type ManagementApi,
  ManagementApiSymbol,
} from '@/common/platform/ManagementApi'
import { type RuntimeApi, RuntimeApiSymbol } from '@/common/platform/RuntimeApi'
import {
  type ScriptingApi,
  ScriptingApiSymbol,
} from '@/common/platform/ScriptingApi'
import { type TabsApi, TabsApiSymbol } from '@/common/platform/TabsApi'
import { ExtStorageService } from '@/common/storage/ExtStorageService'
import { isAnyVideoPlaying } from './isAnyVideoPlaying'

// Danmaku Builds writes this into the folder it swaps builds into.
const MARKER_FILE = 'build.json'

interface LoadedBuild {
  tag: string | null
}

async function readMarkerTag(runtime: RuntimeApi): Promise<string | null> {
  try {
    const response = await fetch(runtime.getURL(MARKER_FILE), {
      cache: 'no-store',
    })
    const marker: unknown = await response.json()
    if (
      typeof marker === 'object' &&
      marker !== null &&
      'tag' in marker &&
      typeof marker.tag === 'string'
    ) {
      return marker.tag
    }
    return null
  } catch {
    return null
  }
}

// Chrome reads an unpacked extension's files straight from its folder, so
// once Danmaku Builds swaps in another build the marker on disk changes while
// the old code keeps running. Reloading picks up the new build.
@injectable('Singleton')
export class BuildSwapReloader {
  // Session storage is cleared whenever the extension reloads, so this holds
  // the tag of the files the running code was loaded from, across worker restarts.
  private readonly loaded = new ExtStorageService<LoadedBuild>(
    'buildSwapReloader.loaded',
    { storageType: 'session' }
  )
  private logger: ILogger

  constructor(
    @inject(AlarmsApiSymbol) private alarms: AlarmsApi,
    @inject(TabsApiSymbol) private tabs: TabsApi,
    @inject(ScriptingApiSymbol) private scripting: ScriptingApi,
    @inject(LoggerSymbol) logger: ILogger,
    @inject(RuntimeApiSymbol) private readonly runtime: RuntimeApi,
    @inject(ManagementApiSymbol) private readonly management: ManagementApi
  ) {
    this.logger = logger.sub('[BuildSwapReloader]')
  }

  setup() {
    this.alarms.onAlarm.addListener(this.handleAlarm)
    void this.start()
  }

  private async start() {
    const { installType } = await this.management.getSelf()
    if (installType !== 'development') {
      return
    }

    if (!(await this.loaded.read())) {
      await this.loaded.set({ tag: await readMarkerTag(this.runtime) })
    }

    if (!(await this.alarms.get(alarmKeys.CHECK_BUILD_SWAP))) {
      await this.alarms.create(alarmKeys.CHECK_BUILD_SWAP, {
        periodInMinutes: 0.5,
      })
    }
  }

  private handleAlarm = async (alarm: chrome.alarms.Alarm) => {
    if (alarm.name !== alarmKeys.CHECK_BUILD_SWAP) {
      return
    }
    const loaded = await this.loaded.read()
    if (!loaded) {
      return
    }
    const tag = await readMarkerTag(this.runtime)
    if (tag === null || tag === loaded.tag) {
      return
    }
    if (await isAnyVideoPlaying(this.tabs, this.scripting)) {
      return
    }
    this.logger.info(`Build changed from ${loaded.tag} to ${tag}, reloading`)
    this.runtime.reload()
  }
}
