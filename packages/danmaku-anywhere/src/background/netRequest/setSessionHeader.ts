import { ExtensionOptionsService } from '@/common/options/extensionOptions/service'
import {
  type ExtensionRuntimeApi,
  ExtensionRuntimeApiSymbol,
} from '@/common/platform/ExtensionRuntimeApi'
import {
  type NetRequestApi,
  NetRequestApiSymbol,
} from '@/common/platform/NetRequestApi'
import { container } from '../ioc'
import { getSelfDomain } from './getSelfDomain'
import { addSessionRule, type SessionRuleHandle } from './sessionRules'

export async function setSessionHeader(
  matchUrl: string,
  headers: Record<string, string>
): Promise<SessionRuleHandle> {
  const extensionOptionsService = container.get(ExtensionOptionsService)
  const options = await extensionOptionsService.get()
  const netRequest = container.get<NetRequestApi>(NetRequestApiSymbol)
  const runtime = container.get<ExtensionRuntimeApi>(ExtensionRuntimeApiSymbol)

  return addSessionRule(netRequest, (id) => ({
    id,
    action: {
      type: 'modifyHeaders',
      requestHeaders: Object.entries(headers).map(([header, value]) => ({
        header,
        operation: 'set',
        value,
      })),
    },
    condition: {
      urlFilter: `|${matchUrl}`,
      resourceTypes: ['xmlhttprequest'],
      initiatorDomains:
        options.restrictInitiatorDomain !== false
          ? [getSelfDomain(runtime)]
          : undefined,
    },
  }))
}
