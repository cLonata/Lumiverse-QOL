import type { SpindleAPI } from 'lumiverse-spindle-types'

export type RecordValue = Record<string, unknown>
export type Branch = 'main' | 'staging'
export interface Block extends RecordValue {
  id: string
  name: string
  content: string
  enabled: boolean
  marker: string | null
  group: string | null
  variables?: RecordValue[]
}
export interface Artifact extends RecordValue {
  id: string
  name: string
  schemaVersion: number
  blocks: Block[]
  description: string
  coverUrl: string | null
  presetVersion: string | null
  source: RecordValue
}
export interface Preset {
  id: string
  name: string
  provider: string
  engine: string
  parameters: RecordValue
  prompts: RecordValue
  prompt_order: Block[]
  metadata: RecordValue
  cache_revision?: number
  created_at: number
  updated_at: number
}
export interface PresetUpdate {
  prompt_order: Block[]
  metadata: RecordValue
  expected_cache_revision: number
}
// Narrow compatibility contract verified against Lumiverse 128555fb.
// Installed lumiverse-spindle-types 0.1.9 predates these runtime APIs.
export interface SyncAPI {
  presets: {
    list(options: { limit: number; offset: number; userId: string }): Promise<{ data: Preset[]; total: number }>
    get(id: string, userId: string): Promise<Preset | null>
    update(id: string, input: PresetUpdate, userId: string): Promise<Preset>
  }
  cors: SpindleAPI['cors']
  userStorage: SpindleAPI['userStorage']
  permissions: SpindleAPI['permissions']
  onFrontendMessage(handler: (payload: unknown, userId: string, frontendSessionId?: string) => void): () => void
  sendToFrontend(payload: unknown, userId: string, options?: { frontendSessionId?: string }): void
}
export interface SyncRecord {
  presetId: string
  branch: Branch
  commit: string
  syncedAt: string
}
