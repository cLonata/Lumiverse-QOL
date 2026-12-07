import { record } from './artifact'
import { sameValue } from './preset'
import type { Preset, SyncAPI, SyncRecord } from './types'

export const PATHS = {
  binding: 'loom-sync/fleuriste-binding.json',
  backup: 'loom-sync/fleuriste-backup.json',
  success: 'loom-sync/fleuriste-success.json',
} as const
export interface Backup {
  phase: 'prepared' | 'verified' | 'conflict'
  savedAt: string
  preset: Preset
}

// getJson's fallback also masks parse and read errors. Only absence is optional.
export async function readOptional<T>(api: SyncAPI, userId: string, path: string): Promise<T | null> {
  if (!await api.userStorage.exists(path, userId)) return null
  const value = await api.userStorage.getJson<T>(path, { userId })
  if (!record(value)) throw new Error(`Invalid stored synchronization record: ${path}.`)
  return value
}

export async function readBinding(api: SyncAPI, userId: string): Promise<string | null> {
  const value = await readOptional<unknown>(api, userId, PATHS.binding)
  if (value === null) return null
  if (!record(value) || typeof value.presetId !== 'string' || !value.presetId) throw new Error('Stored Fleuriste binding is invalid.')
  return value.presetId
}

export async function readSuccess(api: SyncAPI, userId: string): Promise<SyncRecord | null> {
  const value = await readOptional<unknown>(api, userId, PATHS.success)
  if (value === null) return null
  if (!record(value) || typeof value.presetId !== 'string' || !['main', 'staging'].includes(String(value.branch)) || typeof value.commit !== 'string' || !/^[a-f0-9]{40}$/.test(value.commit) || typeof value.syncedAt !== 'string' || !Number.isFinite(Date.parse(value.syncedAt))) throw new Error('Stored synchronization metadata is invalid.')
  return value as unknown as SyncRecord
}

export async function writeVerified(api: SyncAPI, userId: string, path: string, value: unknown) {
  await api.userStorage.setJson(path, value, { userId, indent: 2 })
  const saved = await api.userStorage.getJson<unknown>(path, { userId })
  if (!sameValue(saved, value)) throw new Error('Could not verify synchronization storage. No further writes will be attempted.')
}
