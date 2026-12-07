import { expect, test } from 'bun:test'
import { loomSyncModule } from '../src/modules/loom-sync'

function setupWith(uuid: unknown) {
  const original = globalThis.document
  globalThis.document = { createElement: () => ({ append() {}, remove() {}, setAttribute() {}, addEventListener() {}, removeEventListener() {} }), createTextNode: () => ({}) } as any
  const requests: any[] = []
  const root = { append() {} }
  const cleanup = loomSyncModule.setup({
    uuid,
    ui: { registerDrawerTab: () => ({ root, destroy() {}, onActivate: () => () => {} }) },
    dom: { addStyle: () => () => {} },
    onBackendMessage: () => () => {},
    sendToBackend: (payload: unknown) => requests.push(payload),
  } as any)
  return { requests, done() { cleanup(); globalThis.document = original } }
}

test('Loom Sync session id comes from ctx.uuid.v4() and never crypto.randomUUID', () => {
  const originalRandomUUID = globalThis.crypto.randomUUID
  globalThis.crypto.randomUUID = () => { throw new Error('crypto.randomUUID must not be used') }
  const h = setupWith({ v4: () => 'host-session', v7: () => 'unused' })
  try { expect(h.requests[0].requestId).toBe('host-session-1') }
  finally { h.done(); globalThis.crypto.randomUUID = originalRandomUUID }
})

test('Loom Sync still works on hosts without ctx.uuid', () => {
  const originalRandomUUID = globalThis.crypto.randomUUID
  globalThis.crypto.randomUUID = () => { throw new Error('crypto.randomUUID must not be used') }
  const a = setupWith(undefined), b = setupWith(undefined)
  try {
    expect(a.requests[0].requestId).toMatch(/^[0-9a-f]{32}-1$/)
    expect(a.requests[0].requestId).not.toBe(b.requests[0].requestId)
  } finally { a.done(); b.done(); globalThis.crypto.randomUUID = originalRandomUUID }
})

test('built frontend bundle contains no randomUUID reference', async () => {
  const result = await Bun.build({ entrypoints: ['src/frontend.ts'], target: 'browser' })
  expect(result.success).toBe(true)
  const code = await result.outputs[0].text()
  expect(code).not.toMatch(/randomUUID/)
})
