import type { SpindleFrontendContext } from "lumiverse-spindle-types"
import { modules } from './modules'

export function setup(ctx: SpindleFrontendContext) {
  const dispose = modules.map((module) => module.setup(ctx))

  return () => {
    for (const cleanup of dispose.reverse()) cleanup()
  }
}
