import { compatibleValue, record } from './artifact'
import type { Artifact, Block, Preset, PresetUpdate, RecordValue, SyncAPI } from './types'

export function isFleuriste(preset: Preset): boolean {
  return preset.name === 'Fleuriste' && preset.provider === 'loom'
    && record(preset.metadata) && record(preset.metadata.source)
    && preset.metadata.source.type === 'fleuriste'
}

export async function resolveInstalled(api: SyncAPI, userId: string, boundId: string | null): Promise<Preset> {
  let id = boundId
  if (!id) {
    const candidates = new Set<string>()
    for (let offset = 0; ; ) {
      const page = await api.presets.list({ userId, limit: 200, offset })
      if (!Array.isArray(page.data) || !Number.isSafeInteger(page.total) || page.total < 0) throw new Error('Invalid preset listing.')
      for (const preset of page.data) if (isFleuriste(preset)) candidates.add(preset.id)
      if (candidates.size > 1) throw new Error('Multiple Fleuriste presets found; identity is ambiguous. No preset was changed.')
      offset += page.data.length
      if (offset >= page.total) break
      if (!page.data.length || offset > 100_000) throw new Error('Unable to complete preset listing safely.')
    }
    if (!candidates.size) throw new Error('Install the native Fleuriste Loom preset first (name and Fleuriste source metadata are required).')
    id = [...candidates][0]
  }
  // Always fetch latest state, including when a persistent identity is bound.
  const preset = await api.presets.get(id, userId)
  if (!preset || preset.id !== id || !isFleuriste(preset)) throw new Error('The bound Fleuriste preset is missing or its identity changed. No automatic rebinding was performed.')
  if (!Number.isSafeInteger(preset.cache_revision) || preset.cache_revision! < 0) throw new Error('This Lumiverse version does not expose revision-safe preset updates.')
  if (!Array.isArray(preset.prompt_order) || !record(preset.parameters) || !record(preset.prompts)) throw new Error('Installed preset state is invalid.')
  return preset
}

export function buildUpdate(preset: Preset, artifact: Artifact): PresetUpdate {
  const previous = new Map(preset.prompt_order.map(block => [block.id, block]))
  const blocks: Block[] = artifact.blocks.map(block => {
    const old = previous.get(block.id)
    // A changed marker/category changes the meaning of an enabled selection.
    return { ...block, enabled: old && old.marker === block.marker && old.group === block.group && old.categoryMode === block.categoryMode && typeof old.enabled === 'boolean' ? old.enabled : block.enabled }
  })
  // Radio categories must have at most one selected child after reconciliation.
  for (const category of blocks.filter(b => b.marker === 'category' && b.categoryMode === 'radio')) {
    const children = blocks.filter(b => b.group === category.id)
    const selected = children.find(b => b.enabled && previous.get(b.id)?.enabled && previous.get(b.id)?.group === b.group)
      ?? children.find(b => b.enabled)
    for (const block of children) if (block.id !== selected?.id) block.enabled = false
  }
  const values: RecordValue = {}
  const oldValues = record(preset.metadata.promptVariables) ? preset.metadata.promptVariables : {}
  for (const block of blocks) {
    const bucket: RecordValue = {}
    const candidate = oldValues[block.id]
    const oldBucket: RecordValue = record(candidate) ? candidate : {}
    const oldBlock = previous.get(block.id)
    for (const variable of block.variables ?? []) {
      const oldVariable = oldBlock?.variables?.find(v => v.id === variable.id && v.type === variable.type)
      const value = oldVariable ? oldBucket[String(oldVariable.name)] : undefined
      bucket[String(variable.name)] = compatibleValue(variable, value) ? value : variable.defaultValue
    }
    if (Object.keys(bucket).length) values[block.id] = bucket
  }
  return {
    expected_cache_revision: preset.cache_revision!,
    prompt_order: blocks,
    metadata: {
      ...preset.metadata,
      description: artifact.description,
      coverUrl: artifact.coverUrl,
      _lumiverse_preset_version: artifact.presetVersion,
      schemaVersion: artifact.schemaVersion,
      source: { ...(record(preset.metadata.source) ? preset.metadata.source : {}), ...artifact.source },
      promptVariables: values,
    },
  }
}

export function sameValue(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((v, i) => sameValue(v, b[i]))
  if (!record(a) || !record(b)) return false
  const keys = Object.keys(a)
  return keys.length === Object.keys(b).length && keys.every(key => Object.hasOwn(b, key) && sameValue(a[key], b[key]))
}

export function verifyUpdate(before: Preset, after: Preset | null, input: PresetUpdate): boolean {
  return !!after && after.id === before.id && after.name === before.name
    && after.provider === before.provider && after.engine === before.engine
    && after.created_at === before.created_at
    && Number.isSafeInteger(after.cache_revision) && after.cache_revision! > input.expected_cache_revision
    && sameValue(after.parameters, before.parameters) && sameValue(after.prompts, before.prompts)
    && sameValue(after.prompt_order, input.prompt_order) && sameValue(after.metadata, input.metadata)
}
