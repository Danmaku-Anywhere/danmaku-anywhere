// A store split over several items is missing some of them or they do not
// match, as while another device's write is still syncing in.
export class IncompleteStoreError extends Error {
  constructor(readonly store: string) {
    super(`Option store ${store} is incomplete`)
    this.name = 'IncompleteStoreError'
  }
}
