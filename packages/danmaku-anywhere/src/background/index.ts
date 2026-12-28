import { configureApiStore } from '@danmaku-anywhere/backend-sdk'
import { AlarmManager } from '@/background/alarm/AlarmManager'
import { ContextMenuManager } from '@/background/contextMenu/ContextMenuManager'
import { setupCookieReplay } from '@/background/netRequest/cookieReplay'
import { NetRequestManager } from '@/background/netRequest/NetrequestManager'
import { PortsManager } from '@/background/ports/PortsManager'
import { RpcManager } from '@/background/rpc/RpcManager'
import { MissedInjectionRecoveryService } from '@/background/scripting/MissedInjectionRecoveryService'
import { MountConfigTabReloader } from '@/background/scripting/MountConfigTabReloader'
import { ScriptingManager } from '@/background/scripting/ScriptingManager'
import { BuildSwapReloader } from '@/background/selfReload/BuildSwapReloader'
import { ProviderService } from '@/background/services/providers/ProviderService'
import { CommentShareService } from '@/background/services/sharing/CommentShareService'
import { OptionsManager } from '@/background/syncOptions/OptionsManager'
import { UpgradeFailureBadge } from '@/background/syncOptions/UpgradeFailureBadge'
import { deferredConfigureStore } from '@/background/utils/deferredConfigureStore'
import { generateId } from '@/background/utils/generateId'
import {
  DA_ENV,
  EXTENSION_VERSION,
  IS_DA_PROD,
  isDaEnv,
} from '@/common/constants'
import { platform } from '@/common/platform/platform'
import { attachDevApi } from '@/devApi'
import { setLogService } from './backgroundLogger'
import { container } from './ioc'
import { LogService } from './services/logging/LogService'

configureApiStore({
  baseUrl: import.meta.env.VITE_PROXY_URL,
  daVersion: EXTENSION_VERSION,
})

container.get(OptionsManager).setup()
container.get(UpgradeFailureBadge).setup()
const scriptingManager: ScriptingManager = container.get(ScriptingManager)
scriptingManager.setup()
container.get(MountConfigTabReloader).setup()
container.get(MissedInjectionRecoveryService).setup()
container.get(RpcManager).setup()
container.get(NetRequestManager).setup()
setupCookieReplay()
container.get(AlarmManager).setup()
container.get(CommentShareService).setup()
container.get(BuildSwapReloader).setup()
container.get(PortsManager).setup()

container.get(ProviderService).setup()

setLogService(container.get(LogService))

platform.runtime.getPlatformInfo().then((platformInfo) => {
  if (platformInfo.os === 'android') {
    return
  }
  container.get<ContextMenuManager>(ContextMenuManager).setup()
})

platform.runtime.onInstalled.addListener((details) => {
  if (details.reason === 'install' && !isDaEnv('dev', 'e2e')) {
    void platform.tabs.create({
      url: 'https://docs.danmaku.weeblify.app/getting-started#首次使用',
    })
  }
})

generateId()
void deferredConfigureStore()

if (!IS_DA_PROD) {
  attachDevApi(container, DA_ENV)
}
