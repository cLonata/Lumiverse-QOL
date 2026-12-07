import { fleuriste } from './sources'
import type { Artifact, RecordValue } from './types'

export function record(value: unknown): value is RecordValue {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}
function check(value: unknown, path: string): asserts value {
  if (!value) throw new Error(`Unsupported Loom artifact: ${path}.`)
}
const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value)
const strings = (value: unknown): value is string[] => Array.isArray(value) && value.every(x => typeof x === 'string')
const nullableString = (value: unknown) => value === null || typeof value === 'string'
const identity = (value: unknown): value is string => typeof value === 'string' && value.length > 0 && !['__proto__', 'prototype', 'constructor'].includes(value)

function placement(value: RecordValue) {
  check(['system', 'user', 'assistant', 'user_append', 'assistant_append'].includes(String(value.role)), 'block role')
  check(['pre_history', 'post_history', 'in_history'].includes(String(value.position)), 'block position')
  check(finite(value.depth) && value.depth >= 0, 'block depth')
}

export function compatibleValue(variable: RecordValue, value: unknown): boolean {
  const inRange = (n: unknown) => finite(n) && (!finite(variable.min) || n >= variable.min) && (!finite(variable.max) || n <= variable.max)
  const optionIds = Array.isArray(variable.options) ? variable.options.filter(record).map(x => x.id) : []
  switch (variable.type) {
    case 'text': case 'textarea': return typeof value === 'string'
    case 'number': case 'slider': return inRange(value)
    case 'switch': return value === 0 || value === 1
    case 'select': return typeof value === 'string' && optionIds.includes(value)
    case 'multiselect': return strings(value) && new Set(value).size === value.length && value.every(x => optionIds.includes(x))
    case 'range': return Array.isArray(value) && value.length === 2 && value.every(inRange) && value[0] <= value[1]
    default: return false
  }
}

function variables(value: unknown): asserts value is RecordValue[] {
  check(Array.isArray(value) && value.length <= 512, 'block variables')
  const ids = new Set<string>(), names = new Set<string>()
  for (const v of value) {
    check(record(v) && identity(v.id) && identity(v.name) && typeof v.label === 'string', 'variable identity')
    check(Object.keys(v).every(key => ['id', 'name', 'label', 'type', 'defaultValue', 'description', 'rows', 'min', 'max', 'step', 'options', 'separator'].includes(key)), 'unknown variable field')
    check(!ids.has(v.id) && !names.has(v.name), 'duplicate variable identity')
    ids.add(v.id); names.add(v.name)
    check(v.description === undefined || typeof v.description === 'string', 'variable description')
    for (const key of ['min', 'max', 'step', 'rows']) check(v[key] === undefined || finite(v[key]), `variable ${key}`)
    if (v.type === 'slider' || v.type === 'range') check(finite(v.min) && finite(v.max) && v.min <= v.max, 'variable bounds')
    if (finite(v.min) && finite(v.max)) check(v.min <= v.max, 'variable bounds')
    if (v.step !== undefined) check(finite(v.step) && v.step > 0, 'variable step')
    check(v.separator === undefined || typeof v.separator === 'string', 'variable separator')
    if (v.type === 'select' || v.type === 'multiselect' || v.options !== undefined) {
      check(Array.isArray(v.options) && v.options.length <= 256, 'variable options')
      const options = new Set<string>()
      for (const o of v.options) {
        check(record(o) && identity(o.id) && typeof o.label === 'string' && typeof o.value === 'string' && !options.has(o.id), 'variable option')
        check(Object.keys(o).every(key => ['id', 'label', 'value'].includes(key)), 'unknown option field')
        options.add(o.id)
      }
    }
    check(compatibleValue(v, v.defaultValue), 'variable default')
  }
}

function settings(value: unknown, shape: Record<string, 'string' | 'number' | 'boolean' | 'nullableNumber' | 'strings'>, path: string) {
  check(record(value), path)
  for (const [key, type] of Object.entries(shape)) {
    const item = value[key]
    check(type === 'nullableNumber' ? item === null || finite(item) : type === 'strings' ? strings(item) : type === 'number' ? finite(item) : typeof item === type, `${path}.${key}`)
  }
}

/** Strict native schema v1 validation; no coercion or legacy/ST conversion. */
export function parseArtifact(value: unknown): Artifact {
  check(record(value) && value.schemaVersion === 1, 'schemaVersion (requires 1)')
  const inspect = (item: unknown, depth = 0): void => {
    check(depth < 40, 'excessive nesting')
    if (Array.isArray(item)) item.forEach(v => inspect(v, depth + 1))
    else if (record(item)) for (const [key, child] of Object.entries(item)) {
      check(!['__proto__', 'prototype', 'constructor'].includes(key), 'unsafe property')
      inspect(child, depth + 1)
    }
  }
  inspect(value)
  check(value.id === fleuriste.artifactId && value.name === fleuriste.name, 'Fleuriste identity')
  check(typeof value.description === 'string' && nullableString(value.coverUrl) && nullableString(value.presetVersion), 'display metadata')
  check(finite(value.createdAt) && finite(value.updatedAt) && typeof value.isDefault === 'boolean', 'timestamps/default')
  check(record(value.source) && value.source.type === 'fleuriste' && finite(value.source.importedAt), 'source identity')
  for (const key of ['slug', 'importedName', 'importedVersion']) check(nullableString(value.source[key]), `source.${key}`)
  check(value.lumihubMeta === null && record(value.passthroughMetadata), 'local source metadata')
  check(record(value.modelProfiles) && nullableString(value.lastProfileKey) && record(value.promptVariables), 'profile/variable metadata')
  check(Array.isArray(value.blocks) && value.blocks.length > 0 && value.blocks.length <= 2048, 'blocks')
  const ids = new Set<string>()
  const categories = new Set<string>()
  const blockKeys = new Set(['id', 'name', 'content', 'role', 'enabled', 'position', 'depth', 'marker', 'isLocked', 'color', 'injectionTrigger', 'characterTagTrigger', 'group', 'categoryMode', 'variables', 'placementBinding'])
  for (const b of value.blocks) {
    check(record(b) && identity(b.id) && !ids.has(b.id), 'unique stable block ID')
    ids.add(b.id)
    check(Object.keys(b).every(key => blockKeys.has(key)), 'unknown/sealed block field')
    check(typeof b.name === 'string' && typeof b.content === 'string', 'block content')
    check(typeof b.enabled === 'boolean' && typeof b.isLocked === 'boolean', 'block flags')
    placement(b)
    for (const key of ['marker', 'color', 'group']) check(nullableString(b[key]), `block.${key}`)
    check(strings(b.injectionTrigger) && (b.characterTagTrigger === undefined || strings(b.characterTagTrigger)), 'block triggers')
    check(b.categoryMode == null || b.categoryMode === 'radio' || b.categoryMode === 'checkbox', 'category mode')
    if (b.marker === 'category') { check(b.group === null, 'nested category'); categories.add(b.id) }
    if (b.variables !== undefined) variables(b.variables)
    if (b.placementBinding !== undefined) {
      const binding = b.placementBinding
      check(record(binding) && identity(binding.variableId) && record(binding.options), 'placement binding')
      const variable = (b.variables as RecordValue[] | undefined)?.find(v => v.id === binding.variableId && v.type === 'select')
      check(variable, 'placement variable')
      for (const [id, option] of Object.entries(binding.options)) {
        check((variable.options as RecordValue[]).some(v => v.id === id) && record(option), 'placement option')
        placement(option)
      }
    }
  }
  for (const b of value.blocks) check(b.group === null || categories.has(b.group), 'missing category')
  settings(value.samplerOverrides, { enabled: 'boolean', maxTokens: 'nullableNumber', contextSize: 'nullableNumber', temperature: 'nullableNumber', topP: 'nullableNumber', minP: 'nullableNumber', topK: 'nullableNumber', frequencyPenalty: 'nullableNumber', presencePenalty: 'nullableNumber', repetitionPenalty: 'nullableNumber', streaming: 'boolean' }, 'samplerOverrides')
  settings(value.customBody, { enabled: 'boolean', rawJson: 'string' }, 'customBody')
  settings(value.promptBehavior, { continueNudge: 'string', emptySendNudge: 'string', impersonationPrompt: 'string', groupNudge: 'string', newChatPrompt: 'string', newGroupChatPrompt: 'string', sendIfEmpty: 'string' }, 'promptBehavior')
  settings(value.completionSettings, { assistantPrefill: 'string', reasoningPrefill: 'string', assistantImpersonation: 'string', continuePrefill: 'boolean', continuePostfix: 'string', namesBehavior: 'number', squashSystemMessages: 'boolean', useSystemPrompt: 'boolean', enableWebSearch: 'boolean', sendInlineMedia: 'boolean', enableFunctionCalling: 'boolean', includeUsage: 'boolean' }, 'completionSettings')
  settings(value.advancedSettings, { seed: 'number', customStopStrings: 'strings', collapseMessages: 'boolean', trimIncompleteWords: 'boolean' }, 'advancedSettings')
  for (const [blockId, bucket] of Object.entries(value.promptVariables)) {
    check(record(bucket), 'prompt variable bucket')
    const block = value.blocks.find(b => b.id === blockId)
    check(block, 'orphan prompt variables')
    for (const [name, item] of Object.entries(bucket)) {
      const variable = block.variables?.find((v: RecordValue) => v.name === name)
      check(variable && compatibleValue(variable, item), 'prompt variable value')
    }
  }
  return value as Artifact
}
