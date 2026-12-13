import { installStandalonePlatform } from './installStandalonePlatform'

const sessionId = new URLSearchParams(location.search).get('session')
if (!sessionId) {
  throw new Error('The popup frame needs the preview session id')
}

installStandalonePlatform({
  role: 'popup',
  sessionId,
  tabUrl: window.parent.location.href,
})

await import('@/popup/index')
