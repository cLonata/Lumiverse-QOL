import { describe, expect, test } from 'bun:test'
import { createLoomSync, setupLoomSyncBackend } from '../src/modules/loom-sync/backend'
import { parseArtifact } from '../src/modules/loom-sync/artifact'
import { retrieveArtifact } from '../src/modules/loom-sync/remote'
import { buildUpdate } from '../src/modules/loom-sync/preset'
import { fleuriste } from '../src/modules/loom-sync/sources'
import { PATHS } from '../src/modules/loom-sync/storage'
import type { Preset, SyncAPI } from '../src/modules/loom-sync/types'

const clone = <T>(value: T): T => structuredClone(value)
const sha = 'a'.repeat(40)

// Native schema v1 fixture matching Fleuriste's compiler, not a published artifact.
export function artifact() {
  return {
    id: fleuriste.artifactId, name: 'Fleuriste', schemaVersion: 1,
    description: 'Source description', coverUrl: null, presetVersion: '0.1.0',
    createdAt: 0, updatedAt: 0, isDefault: false, lumihubMeta: null, passthroughMetadata: {},
    source: { type: 'fleuriste', slug: null, importedName: 'Atelier 3.3', importedVersion: '9', importedAt: 0 },
    blocks: [{ id: 'stable-block', name: 'Block', content: 'New source content', enabled: true,
      role: 'system', position: 'pre_history', depth: 0, marker: null, isLocked: false,
      color: null, injectionTrigger: [], group: null, categoryMode: null,
      variables: [{ id: 'tone-id', name: 'tone', label: 'Tone', type: 'text', defaultValue: 'default' }] }],
    samplerOverrides: { enabled: true, maxTokens: null, contextSize: null, temperature: 1, topP: 1, minP: null, topK: null, frequencyPenalty: 0, presencePenalty: 0, repetitionPenalty: 1, streaming: true },
    customBody: { enabled: false, rawJson: '{}' },
    promptBehavior: { continueNudge: '', emptySendNudge: '', impersonationPrompt: '', groupNudge: '', newChatPrompt: '', newGroupChatPrompt: '', sendIfEmpty: '' },
    completionSettings: { assistantPrefill: '', reasoningPrefill: '', assistantImpersonation: '', continuePrefill: false, continuePostfix: '', namesBehavior: 0, squashSystemMessages: false, useSystemPrompt: true, enableWebSearch: false, sendInlineMedia: true, enableFunctionCalling: true, includeUsage: false },
    advancedSettings: { seed: -1, customStopStrings: [], collapseMessages: false, trimIncompleteWords: false },
    modelProfiles: {}, lastProfileKey: null, promptVariables: {},
  }
}

function harness() {
  const remote = artifact()
  const initial: Preset = {
    id: 'installed-local-id', name: 'Fleuriste', provider: 'loom', engine: 'loom',
    parameters: { samplerOverrides: { temperature: 0.7 }, customBody: { enabled: true, rawJson: '{"user":true}' } },
    prompts: { promptBehavior: { continueNudge: 'User preference' } },
    prompt_order: [{ ...clone(remote.blocks[0]), content: 'Old content', enabled: false }],
    metadata: { source: clone(remote.source), unrelated: { keep: true }, modelProfiles: { profile: 'binding' }, lastProfileKey: 'profile', promptVariables: { 'stable-block': { tone: 'user value' } } },
    cache_revision: 7, created_at: 1, updated_at: 2,
  }
  const rows = new Map([['alice', [clone(initial)]], ['bob', [clone(initial)]]])
  const storage = new Map<string, unknown>()
  const urls: string[] = [], writes: { id: string; userId: string; input: unknown }[] = []
  const replies: { payload: any; userId: string; options: unknown }[] = []
  let listener: Parameters<SyncAPI['onFrontendMessage']>[0] | undefined
  const api = {
    presets: {
      async list({ userId, limit, offset }) { const data = rows.get(userId) ?? []; return { data: clone(data.slice(offset, offset + limit)), total: data.length } },
      async get(id, userId) { return clone(rows.get(userId)?.find(p => p.id === id) ?? null) },
      async update(id, input, userId) {
        writes.push({ id, input: clone(input), userId })
        const preset = rows.get(userId)!.find(p => p.id === id)!
        if (preset.cache_revision !== input.expected_cache_revision) throw Object.assign(new Error('conflict'), { code: 'PRESET_REVISION_CONFLICT' })
        Object.assign(preset, { prompt_order: clone(input.prompt_order), metadata: clone(input.metadata), cache_revision: preset.cache_revision + 1, updated_at: 3 })
        return clone(preset)
      },
    },
    async cors(url, options) {
      urls.push(url)
      expect(options?.headers).toEqual({ Accept: 'application/json', 'Cache-Control': 'no-cache, no-store' })
      return { status: 200, body: JSON.stringify(url.includes('api.github.com') ? { sha } : remote) }
    },
    permissions: { async getGranted() { return ['app_manipulation', 'presets', 'cors_proxy'] }, onDenied() { return () => {} } },
    userStorage: {
      async exists(path, userId) { return storage.has(`${userId}:${path}`) },
      async getJson(path, options) { if (!storage.has(`${options?.userId}:${path}`)) throw new Error('missing storage'); return clone(storage.get(`${options?.userId}:${path}`)) },
      async setJson(path, value, options) { storage.set(`${options?.userId}:${path}`, clone(value)) },
    },
    onFrontendMessage(handler) { listener = handler; return () => { listener = undefined } },
    sendToFrontend(payload, userId, options) { replies.push({ payload, userId, options }) },
  } as SyncAPI
  const sync = createLoomSync(api)
  return { api, sync, remote, initial, rows, storage, urls, writes, replies,
    message: (payload: unknown, userId = 'alice', session = 'session-a') => listener?.(payload, userId, session),
    run: (branch: unknown = 'main', source: unknown = 'fleuriste', user = 'alice') => sync.forceUpdate(user, source, branch) }
}

describe('Loom sync transaction', () => {
  test('updates in place, preserves user fields and stable IDs, verifies before recording success', async () => {
    const h = harness()
    const result = await h.run()
    const saved = h.rows.get('alice')![0]
    expect(result).toMatchObject({ presetId: h.initial.id, branch: 'main', commit: sha })
    expect(saved.id).toBe(h.initial.id)
    expect(saved.prompt_order[0]).toMatchObject({ id: 'stable-block', content: 'New source content', enabled: false })
    expect(saved.parameters).toEqual(h.initial.parameters)
    expect(saved.prompts).toEqual(h.initial.prompts)
    expect(saved.metadata).toMatchObject({ unrelated: { keep: true }, modelProfiles: { profile: 'binding' }, lastProfileKey: 'profile', promptVariables: { 'stable-block': { tone: 'user value' } } })
    expect(h.storage.get(`alice:${PATHS.backup}`)).toMatchObject({ phase: 'verified', preset: h.initial })
    expect(h.storage.get(`alice:${PATHS.success}`)).toEqual(result)
    expect(h.writes).toHaveLength(1)
  })
  test('same-version force updates and branch switches reuse the bound ID without duplication', async () => {
    const h = harness()
    await h.run(); await h.run(); await h.run('staging')
    expect(h.rows.get('alice')).toHaveLength(1)
    expect(h.writes.map(w => w.id)).toEqual(Array(3).fill(h.initial.id))
    expect(h.urls.some(url => url.includes('/commits/main?'))).toBe(true)
    expect(h.urls.some(url => url.includes('/commits/staging?'))).toBe(true)
    expect(h.urls.filter(url => url.includes('raw.githubusercontent.com')).every(url => url.includes(`/${sha}/dist/Fleuriste.loom.json?`))).toBe(true)
    expect(h.storage.size).toBe(3)
  })
  test.each(['missing', 'ambiguous', 'wrong provenance'])('%s installed preset does not mutate', async mode => {
    const h = harness()
    if (mode === 'missing') h.rows.set('alice', [])
    if (mode === 'ambiguous') h.rows.get('alice')!.push({ ...clone(h.initial), id: 'duplicate' })
    if (mode === 'wrong provenance') h.rows.get('alice')![0].metadata.source = { type: 'other' }
    await expect(h.run()).rejects.toThrow()
    expect(h.writes).toHaveLength(0)
  })
  test('pagination detects ambiguity beyond the first page', async () => {
    const h = harness()
    h.rows.set('alice', [...Array.from({ length: 200 }, (_, i) => ({ ...clone(h.initial), name: i ? 'Other' : 'Fleuriste', id: String(i) })), { ...clone(h.initial), id: 'late-match' }])
    await expect(h.run()).rejects.toThrow('ambiguous')
    expect(h.writes).toHaveLength(0)
  })
  test('binding prevents accidental replacement by a later duplicate', async () => {
    const h = harness(); await h.run()
    h.rows.get('alice')!.push({ ...clone(h.initial), id: 'duplicate' })
    await h.run()
    expect(h.writes[1].id).toBe(h.initial.id)
    h.rows.set('alice', [{ ...clone(h.initial), id: 'replacement' }])
    await expect(h.run()).rejects.toThrow('bound Fleuriste preset is missing')
  })
  test.each([['evil', 'main'], ['fleuriste', '../main'], ['fleuriste', 'Main'], ['__proto__', 'main']])('rejects source %s / branch %s before HTTP', async (source, branch) => {
    const h = harness(); await expect(h.run(branch, source)).rejects.toThrow('Unsupported')
    expect(h.urls).toHaveLength(0); expect(h.writes).toHaveLength(0)
  })
  test.each(['branch', 'artifact', 'invalid JSON', 'http', 'transport'])('%s retrieval failure leaves preset untouched', async mode => {
    const h = harness(), cors = h.api.cors
    h.api.cors = async (url, options) => {
      if (mode === 'branch' || !url.includes('api.github.com')) {
        if (mode === 'transport') throw new Error('Network failed')
        return { status: mode === 'invalid JSON' ? 200 : mode === 'http' ? 503 : 404, body: 'broken JSON' }
      }
      return cors(url, options)
    }
    await expect(h.run()).rejects.toThrow()
    expect(h.rows.get('alice')![0]).toEqual(h.initial)
    expect(h.writes).toHaveLength(0); expect(h.storage.size).toBe(0)
  })
  test('network deadline rejects a stalled download', async () => {
    const h = harness(); h.api.cors = () => new Promise(() => {})
    await expect(retrieveArtifact(h.api, 'fleuriste', 'main', 5)).rejects.toThrow('timed out')
  })
  test('rejects oversized, invalid commit and incomplete proxy responses', async () => {
    for (const response of [{ status: 200, body: 'x'.repeat(4 * 1024 * 1024 + 1) }, { status: 200, body: '{"sha":"../main"}' }, { body: '{}' }]) {
      const h = harness(); h.api.cors = async () => response
      await expect(h.run()).rejects.toThrow(); expect(h.writes).toHaveLength(0)
    }
  })
  test('missing permissions and APIs fail gracefully', async () => {
    const h = harness(); h.api.permissions.getGranted = async () => ['app_manipulation']
    await expect(h.run()).rejects.toThrow('permissions')
    expect(h.urls).toHaveLength(0)
    h.api.presets = undefined as any
    await expect(h.run()).rejects.toThrow('capabilities')
  })
  test('missing cache revision refuses a write', async () => {
    const h = harness(); delete h.rows.get('alice')![0].cache_revision
    await expect(h.run()).rejects.toThrow('revision-safe')
    expect(h.writes).toHaveLength(0)
  })
  test('revision conflict is never retried and does not record success', async () => {
    const h = harness(), update = h.api.presets.update
    h.api.presets.update = async (...args) => { h.rows.get('alice')![0].cache_revision!++; return update(...args) }
    await expect(h.run()).rejects.toThrow('revision conflict')
    expect(h.writes).toHaveLength(1)
    expect(h.rows.get('alice')![0].prompt_order).toEqual(h.initial.prompt_order)
    expect(h.storage.has(`alice:${PATHS.success}`)).toBe(false)
    expect(h.storage.get(`alice:${PATHS.backup}`)).toMatchObject({ phase: 'conflict' })
  })
  test('simultaneous requests are rejected while other accounts remain independent', async () => {
    const h = harness()
    const first = h.run()
    await expect(h.run('staging')).rejects.toThrow('already running')
    await Promise.all([first, h.run('main', 'fleuriste', 'bob')])
    expect(h.writes.map(w => w.userId).sort()).toEqual(['alice', 'bob'])
    expect(h.storage.size).toBe(6)
  })
  test.each(['write failure', 'corrupt readback', 'unreadable previous backup'])('%s prevents mutation', async mode => {
    const h = harness(), set = h.api.userStorage.setJson, get = h.api.userStorage.getJson
    if (mode === 'unreadable previous backup') h.storage.set(`alice:${PATHS.backup}`, 'corrupt')
    h.api.userStorage.setJson = async (path, value, options) => {
      if (path === PATHS.backup && mode === 'write failure') throw new Error('disk full')
      await set(path, value, options)
    }
    h.api.userStorage.getJson = async (path, options) => {
      if (path === PATHS.backup && mode !== 'write failure') throw new Error('parse/readback failure')
      return get(path, options)
    }
    await expect(h.run()).rejects.toThrow(); expect(h.writes).toHaveLength(0)
  })
  test('failed post-write verification retains recoverable backup and blocks subsequent writes', async () => {
    const h = harness(), update = h.api.presets.update
    h.api.presets.update = async (...args) => { const result = await update(...args); h.rows.get('alice')![0].prompt_order[0].content = 'Unexpected'; return result }
    await expect(h.run()).rejects.toThrow('verification failed')
    await expect(h.run()).rejects.toThrow('recovery review')
    expect(h.writes).toHaveLength(1)
    expect(h.storage.get(`alice:${PATHS.backup}`)).toMatchObject({ phase: 'prepared', preset: h.initial })
    expect(h.storage.has(`alice:${PATHS.success}`)).toBe(false)
  })
  test('uncertain write failure remains blocked across backend recreation', async () => {
    const h = harness(); h.api.presets.update = async () => { throw new Error('connection lost') }
    await expect(h.run()).rejects.toThrow('uncertain')
    await expect(createLoomSync(h.api).forceUpdate('alice', 'fleuriste', 'main')).rejects.toThrow('recovery review')
  })
  test('metadata persistence failure never reports success', async () => {
    const h = harness(), set = h.api.userStorage.setJson
    h.api.userStorage.setJson = async (path, value, options) => { if (path === PATHS.success) throw new Error('disk full'); await set(path, value, options) }
    await expect(h.run()).rejects.toThrow('disk full')
    expect(h.storage.get(`alice:${PATHS.backup}`)).toMatchObject({ phase: 'prepared' })
  })
})

describe('native schema and reconciliation', () => {
  test('a new radio default does not displace a compatible user selection', () => {
    const h = harness(), a = parseArtifact(h.remote)
    const category = { ...a.blocks[0], id: 'category', marker: 'category', categoryMode: 'radio' }
    const existing = { ...a.blocks[0], group: 'category', enabled: true }
    h.initial.prompt_order = [category, existing]
    a.blocks = [category, { ...existing, id: 'new-default' }, existing]
    expect(buildUpdate(h.initial, a).prompt_order.map(b => [b.id, b.enabled])).toEqual([
      ['category', true], ['new-default', false], ['stable-block', true],
    ])
  })
  test('respects native editor collection limits', () => {
    const a = artifact()
    a.blocks = Array.from({ length: 2049 }, (_, i) => ({ ...clone(a.blocks[0]), id: `b-${i}` }))
    expect(() => parseArtifact(a)).toThrow('blocks')
    const b = artifact()
    b.blocks[0].variables = Array.from({ length: 513 }, (_, i) => ({ ...clone(b.blocks[0].variables[0]), id: `v-${i}`, name: `v-${i}` }))
    expect(() => parseArtifact(b)).toThrow('block variables')
  })
  test.each(['schema', 'identity', 'duplicate', 'role', 'variables', 'unknown variable', 'sealed', 'settings', 'group'])('rejects invalid %s before mutation', async mode => {
    const h = harness(), a: any = h.remote
    if (mode === 'schema') a.schemaVersion = 2
    if (mode === 'identity') a.id = 'different'
    if (mode === 'duplicate') a.blocks.push(clone(a.blocks[0]))
    if (mode === 'role') a.blocks[0].role = 'unknown'
    if (mode === 'variables') a.blocks[0].variables[0].type = 'unknown'
    if (mode === 'unknown variable') a.blocks[0].variables[0].future = true
    if (mode === 'sealed') a.blocks[0].sealed = true
    if (mode === 'settings') a.completionSettings = {}
    if (mode === 'group') a.blocks[0].group = 'missing-category'
    await expect(h.run()).rejects.toThrow('Unsupported Loom artifact')
    expect(h.writes).toHaveLength(0)
  })
  test('stable variable identity survives rename; incompatible values reset; removed blocks are pruned', () => {
    const h = harness(), a = parseArtifact(h.remote)
    a.blocks[0].variables![0].name = 'renamed'
    expect(buildUpdate(h.initial, a).metadata.promptVariables).toEqual({ 'stable-block': { renamed: 'user value' } })
    a.blocks[0].variables![0] = { id: 'tone-id', name: 'renamed', type: 'switch', defaultValue: 1 }
    expect(buildUpdate(h.initial, a).metadata.promptVariables).toEqual({ 'stable-block': { renamed: 1 } })
    a.blocks[0].id = 'replacement'
    expect(buildUpdate(h.initial, a).prompt_order.map(b => b.id)).toEqual(['replacement'])
    expect(buildUpdate(h.initial, a).metadata.promptVariables).toEqual({ replacement: { renamed: 1 } })
  })
})

test('backend validates messages, scopes replies to authenticated user/session, and disposes', async () => {
  const h = harness(), dispose = setupLoomSyncBackend(h.api)
  h.message({ type: 'loom_sync', requestId: '../../bad', action: 'update' })
  h.message({ type: 'unrelated', requestId: 'x' })
  expect(h.replies).toHaveLength(0)
  h.message({ type: 'loom_sync', requestId: 'valid-1', action: 'update', source: 'evil', branch: 'main', userId: 'bob' })
  await new Promise(resolve => setTimeout(resolve, 0))
  expect(h.replies[0]).toMatchObject({ userId: 'alice', options: { frontendSessionId: 'session-a' }, payload: { error: 'Unsupported preset source.' } })
  dispose(); h.message({ type: 'loom_sync', requestId: 'valid-2', action: 'status' })
  expect(h.replies).toHaveLength(1)
})
