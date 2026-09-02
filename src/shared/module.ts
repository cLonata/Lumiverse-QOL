import type { SpindleFrontendContext } from 'lumiverse-spindle-types'

export interface QoLModule {
  setup(context: SpindleFrontendContext): () => void
}
