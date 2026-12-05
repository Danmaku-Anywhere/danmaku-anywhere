import type { NetworkMock } from '../setup/profile'
import { bundledLoginProbeHosts } from './catalog'
import { EXAMPLE_SESSION_URL } from './exampleSource'

// The providers list runs each configured provider's login probe on render.
// Specs that visit /providers mock the probes so network strict-mode and the
// console gate stay clean. The example source reports logged in; a shipped
// built-in's probe gets an empty body, which reads as logged out.
export function mockLoginProbes(): NetworkMock[] {
  const shipped = bundledLoginProbeHosts().map((host): NetworkMock => ({
    pattern: (url: URL) => url.hostname === host,
    respond: (route) => route.fulfill({ json: {} }),
  }))
  return [
    ...shipped,
    {
      pattern: EXAMPLE_SESSION_URL,
      respond: (route) => route.fulfill({ json: { loggedIn: true } }),
    },
  ]
}
