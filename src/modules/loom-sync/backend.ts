import { record } from './artifact'
import { buildUpdate, resolveInstalled, verifyUpdate } from './preset'
import { retrieveArtifact } from './remote'
import { resolveSource } from './sources'
import { PATHS, readBinding, readOptional, readSuccess, writeVerified } from './storage'
import type { Backup } from './storage'
import type { SyncAPI, SyncRecord } from './types'

export function createLoomSync(api: SyncAPI) {
  // One operation per authenticated user covers binding, backup and preset writes.
  // With one allowlisted source it is stronger than a per-preset lock.
  const running = new Set<string>()

  async function forceUpdate(userId: string, sourceId: unknown, branch: unknown): Promise<SyncRecord> {
    resolveSource(sourceId, branch)
    if (!userId) throw new Error('Authenticated user context is required.')
    if (running.has(userId)) throw new Error('A Fleuriste synchronization is already running.')
    running.add(userId)
    try {
      if (!api.presets?.list || !api.presets?.get || !api.presets?.update || !api.cors || !api.userStorage?.getJson || !api.userStorage?.setJson || !api.userStorage?.exists || !api.permissions?.getGranted) throw new Error('This Lumiverse version lacks required Loom synchronization capabilities.')
      const permissions = await api.permissions.getGranted()
      if (!['presets', 'cors_proxy'].every(p => permissions.includes(p))) throw new Error('Grant presets and cors_proxy permissions in extension settings before synchronizing.')
      const backup = await readOptional<Backup>(api, userId, PATHS.backup)
      if (backup && !['verified', 'conflict'].includes(backup.phase)) throw new Error('A previous update needs recovery review. Download the backup; automatic updates are blocked to preserve it.')
      const remote = await retrieveArtifact(api, sourceId, branch)
      const preset = await resolveInstalled(api, userId, await readBinding(api, userId))
      const input = buildUpdate(preset, remote.artifact)
      await writeVerified(api, userId, PATHS.binding, { presetId: preset.id })
      const snapshot: Backup = { phase: 'prepared', savedAt: new Date().toISOString(), preset }
      await writeVerified(api, userId, PATHS.backup, snapshot)
      try {
        await api.presets.update(preset.id, input, userId)
      } catch (error) {
        // Only a positively identified revision conflict proves this write was rejected.
        if (record(error) && error.code === 'PRESET_REVISION_CONFLICT') {
          await writeVerified(api, userId, PATHS.backup, { ...snapshot, phase: 'conflict' })
          throw new Error('Preset revision conflict. No retry was made; reload Loom before trying again.')
        }
        throw new Error(`Preset update failed or its result is uncertain. Backup retained; review recovery before retrying. ${error instanceof Error ? error.message : ''}`)
      }
      const saved = await api.presets.get(preset.id, userId)
      if (!verifyUpdate(preset, saved, input)) throw new Error('Post-update verification failed. Backup retained; automatic updates are blocked pending recovery review.')
      const success: SyncRecord = { presetId: preset.id, branch: remote.branch, commit: remote.commit, syncedAt: new Date().toISOString() }
      await writeVerified(api, userId, PATHS.success, success)
      await writeVerified(api, userId, PATHS.backup, { ...snapshot, phase: 'verified' })
      return success
    } finally { running.delete(userId) }
  }

  return { forceUpdate, isRunning: (userId: string) => running.has(userId) }
}

export function setupLoomSyncBackend(api: SyncAPI): () => void {
  const sync = createLoomSync(api)
  return api.onFrontendMessage((payload, userId, frontendSessionId) => {
    if (!record(payload) || payload.type !== 'loom_sync' || typeof payload.requestId !== 'string' || !/^[a-zA-Z0-9-]{1,80}$/.test(payload.requestId) || !userId) return
    const reply = (result: unknown) => api.sendToFrontend({ type: 'loom_sync_result', requestId: payload.requestId, ...result as object }, userId, { frontendSessionId })
    void (async () => {
      try {
        if (payload.action === 'status') {
          const backup = await readOptional<Backup>(api, userId, PATHS.backup)
          reply({ record: await readSuccess(api, userId), running: sync.isRunning(userId), recovery: backup?.phase === 'prepared' })
        } else if (payload.action === 'update') {
          reply({ record: await sync.forceUpdate(userId, payload.source, payload.branch), message: 'Fleuriste synchronized and verified. Reopen Loom to refresh an open editor.' })
        } else if (payload.action === 'backup') {
          const backup = await readOptional<Backup>(api, userId, PATHS.backup)
          if (!backup) throw new Error('No backup is available yet.')
          reply({ backup, message: 'Backup downloaded.' })
        } else throw new Error('Unsupported Loom sync action.')
      } catch (error) {
        reply({ error: error instanceof Error ? error.message : 'Loom synchronization failed.', running: sync.isRunning(userId) })
      }
    })()
  })
}
