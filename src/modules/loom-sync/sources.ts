import type { Branch } from './types'

export const fleuriste = Object.freeze({
  id: 'fleuriste',
  name: 'Fleuriste',
  repository: 'cLonata/Lumiverse-Fleuriste',
  artifactPath: 'dist/Fleuriste.loom.json',
  // SHA-256-derived stableUuid('fleuriste:loom') from Fleuriste's compiler.
  artifactId: '008628cf-6289-5310-a86a-37b289991979',
})

export function resolveSource(source: unknown, branch: unknown): { source: typeof fleuriste; branch: Branch } {
  if (source !== fleuriste.id) throw new Error('Unsupported preset source.')
  if (branch !== 'main' && branch !== 'staging') throw new Error('Unsupported source branch.')
  return { source: fleuriste, branch }
}
