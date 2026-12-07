import { expect, test } from 'bun:test'
import { loomSyncModule } from '../src/modules/loom-sync'

// Minimal DOM harness checks controls/lifecycle; it does not assert browser layout.
class ElementStub {
  children: ElementStub[] = []
  textContent = ''
  value = ''
  disabled = false
  removed = false
  listeners = new Map<string, () => void>()
  constructor(public tag: string) {}
  append(...children: ElementStub[]) {
    this.children.push(...children)
    if (this.tag === 'select' && !this.value) this.value = children[0]?.value ?? ''
  }
  setAttribute() {}
  addEventListener(event: string, fn: () => void) { this.listeners.set(event, fn) }
  removeEventListener(event: string) { this.listeners.delete(event) }
  remove() { this.removed = true }
  find(text: string): ElementStub | undefined { return this.textContent === text ? this : this.children.map(c => c.find(text)).find(Boolean) }
}

test('native drawer controls, busy state, scoped replies and complete lifecycle cleanup', () => {
  const original = globalThis.document
  globalThis.document = { createElement: (tag: string) => new ElementStub(tag), createTextNode: (text: string) => Object.assign(new ElementStub('#text'), { textContent: text }) } as any
  const root = new ElementStub('root'), requests: any[] = [], cleanups: string[] = []
  let message: (payload: unknown) => void = () => {}
  let cleanup: (() => void) | undefined
  try {
    cleanup = loomSyncModule.setup({
      ui: { registerDrawerTab(options: unknown) {
        expect(options).toEqual({ id: 'loom-sync', title: 'Loom Preset Sync' })
        return { root, destroy: () => cleanups.push('tab'), onActivate: () => () => cleanups.push('activate') }
      } },
      dom: { addStyle: () => () => cleanups.push('style') },
      onBackendMessage: (fn: typeof message) => { message = fn; return () => cleanups.push('message') },
      sendToBackend: (payload: unknown) => requests.push(payload),
    } as any)
    const button = root.find('Force Update')!
    expect(requests[0].action).toBe('status')
    message({ type: 'loom_sync_result', requestId: requests[0].requestId, running: false, record: null })
    button.listeners.get('click')!()
    expect(button.disabled).toBe(true)
    expect(requests[1]).toMatchObject({ action: 'update', source: 'fleuriste', branch: 'main' })
    button.listeners.get('click')!()
    expect(requests).toHaveLength(2)
    message({ type: 'loom_sync_result', requestId: 'foreign-request', message: 'Ignore me' })
    expect(button.disabled).toBe(true)
    message({ type: 'loom_sync_result', requestId: requests[1].requestId, message: 'Verified', record: { branch: 'main', commit: 'a'.repeat(40), syncedAt: '2026-12-08T00:00:00.000Z' } })
    expect(button.disabled).toBe(false)
    expect(root.find('Verified')).toBeDefined()
    cleanup(); cleanup = undefined
    expect(cleanups.sort()).toEqual(['activate', 'message', 'style', 'tab'])
    expect(root.children[0].removed).toBe(true)
    expect(button.listeners.size).toBe(0)
    message({ type: 'loom_sync_result', requestId: requests[1].requestId, message: 'Late response' })
    expect(root.find('Late response')).toBeUndefined()
  } finally { cleanup?.(); globalThis.document = original }
})

test('missing optional placement does not interrupt other modules', () => {
  expect(typeof loomSyncModule.setup({ ui: {} } as any)).toBe('function')
})
