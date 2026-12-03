import { injectable } from 'inversify'
import { setupContentPing } from '@/background/ports/contentPing'
import { setupExtractMedia } from '@/background/ports/mediaExtraction'

@injectable('Singleton')
export class PortsManager {
  setup() {
    setupExtractMedia()
    setupContentPing()
  }
}
