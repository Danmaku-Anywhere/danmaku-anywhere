import { beforeEach } from 'vitest'
import { installFakePlatform } from './platform/createFakePlatform'

// jsdom has no Web Locks. A test never has two upgrade services competing
// for the lock, so granting each request straight away is enough.
if (!('locks' in navigator)) {
  Object.defineProperty(navigator, 'locks', {
    configurable: true,
    value: {
      request: (_name: string, callback: () => unknown) => {
        return Promise.resolve().then(callback)
      },
    },
  })
}

// Modules that read the platform while loading need one before any test runs.
installFakePlatform()

beforeEach(() => {
  installFakePlatform()
})
