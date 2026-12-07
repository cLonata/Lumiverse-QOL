import { setupLoomSyncBackend } from './modules/loom-sync/backend'
import type { SyncAPI } from './modules/loom-sync/types'

declare const spindle: import('lumiverse-spindle-types').SpindleAPI

setupLoomSyncBackend(spindle as unknown as SyncAPI)

type ProvisionRecord = {
  simTrackerPresetName: string
  simTrackerPresetRevision: number
  simTrackerTemplateId: string
  provisionedByQolVersion: string
}

const PROVISION_RECORD_PATH = 'simtracker-preset-provision.json'

spindle.onFrontendMessage(async (payload: unknown, userId: string) => {
  if (!payload || typeof payload !== 'object') return
  const message = payload as { type?: unknown; record?: unknown }
  if (message.type === 'simtracker_preset_provisioning_get') {
    const record = await spindle.userStorage.getJson<ProvisionRecord | null>(PROVISION_RECORD_PATH, { fallback: null, userId })
    spindle.sendToFrontend({ type: 'simtracker_preset_provisioning_record', record })
    return
  }
  if (message.type !== 'simtracker_preset_provisioned' || !message.record || typeof message.record !== 'object') return
  const record = message.record as ProvisionRecord
  if (record.simTrackerPresetName !== 'cLonata Lumiverse QOL' || !Number.isInteger(record.simTrackerPresetRevision) || record.simTrackerPresetRevision < 0 || typeof record.simTrackerTemplateId !== 'string' || typeof record.provisionedByQolVersion !== 'string') return
  await spindle.userStorage.setJson(PROVISION_RECORD_PATH, record, { userId, indent: 2 })
})
