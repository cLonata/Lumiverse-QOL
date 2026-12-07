import type { QoLModule } from '../../shared/module'
import { record } from './artifact'
import { loomSyncStyles } from './styles'

// Hosts without frontend-uuid-v1 lack ctx.uuid; correlation only needs uniqueness.
function fallbackSession() {
  return Array.from(globalThis.crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('')
}

export const loomSyncModule: QoLModule = {
  setup(ctx) {
    // An unavailable optional native placement must not break tracker setup.
    if (!ctx.ui.registerDrawerTab || !ctx.onBackendMessage || !ctx.sendToBackend) return () => {}
    let tab: ReturnType<typeof ctx.ui.registerDrawerTab>
    try { tab = ctx.ui.registerDrawerTab({ id: 'loom-sync', title: 'Loom Preset Sync' }) }
    catch (error) { console.warn('[Lumiverse QoL] Loom Sync placement unavailable', error); return () => {} }
    const removeStyle = ctx.dom.addStyle(loomSyncStyles)
    const root = document.createElement('section')
    root.className = 'lqol-loom-sync'
    const heading = document.createElement('h3')
    heading.textContent = 'Loom Preset Sync'
    const controls = document.createElement('div')
    controls.className = 'lqol-loom-sync-controls'
    function select(labelText: string, options: [string, string][]) {
      const label = document.createElement('label')
      label.append(document.createTextNode(labelText))
      const input = document.createElement('select')
      for (const [value, text] of options) {
        const option = document.createElement('option')
        option.value = value; option.textContent = text
        input.append(option)
      }
      label.append(input); controls.append(label)
      return input
    }
    const source = select('Preset', [['fleuriste', 'Fleuriste']])
    const branch = select('Branch', [['main', 'Main'], ['staging', 'Staging']])
    const update = document.createElement('button')
    update.type = 'button'; update.textContent = 'Force Update'
    const backup = document.createElement('button')
    backup.type = 'button'; backup.textContent = 'Download backup'
    controls.append(update, backup)
    const status = document.createElement('p')
    status.setAttribute('role', 'status'); status.setAttribute('aria-live', 'polite')
    status.textContent = 'Checking synchronization status…'
    const last = document.createElement('p')
    last.className = 'lqol-loom-sync-last'
    last.textContent = 'No successful synchronization recorded.'
    root.append(heading, controls, status, last); tab.root.append(root)
    const pending = new Map<string, { action: string; timer: ReturnType<typeof setTimeout> }>()
    const urls = new Set<string>()
    let disposed = false, busy = false, sequence = 0
    const session = ctx.uuid?.v4() ?? fallbackSession()
    function setBusy(value: boolean) {
      busy = value
      update.disabled = value; source.disabled = value; branch.disabled = value
      root.setAttribute('aria-busy', String(value))
    }
    function request(action: string) {
      if (disposed || (action === 'status' && [...pending.values()].some(p => p.action === 'status'))) return
      const requestId = `${session}-${++sequence}`
      const timer = setTimeout(() => {
        pending.delete(requestId)
        status.textContent = action === 'update' ? 'Update response unavailable; checking backend status. Do not assume the preset was unchanged.' : 'Backend response unavailable. Check that the extension backend is running.'
        // Polling queries the backend lock before enabling another write.
      }, action === 'update' ? 90_000 : 15_000)
      pending.set(requestId, { action, timer })
      try { ctx.sendToBackend({ type: 'loom_sync', requestId, action, source: source.value, branch: branch.value }) }
      catch (error) {
        clearTimeout(timer); pending.delete(requestId)
        status.textContent = error instanceof Error ? error.message : 'Backend communication failed.'
        if (action === 'update') setBusy(false)
      }
    }
    const unsubscribe = ctx.onBackendMessage(payload => {
      if (disposed || !record(payload) || payload.type !== 'loom_sync_result' || typeof payload.requestId !== 'string') return
      const operation = pending.get(payload.requestId)
      if (!operation) return
      clearTimeout(operation.timer); pending.delete(payload.requestId)
      if (operation.action === 'update') setBusy(payload.running === true)
      if (operation.action === 'status' && typeof payload.running === 'boolean' && ![...pending.values()].some(p => p.action === 'update')) setBusy(payload.running)
      if (typeof payload.error === 'string') status.textContent = payload.error
      else if (typeof payload.message === 'string') status.textContent = payload.message
      else if (operation.action === 'status' && status.textContent === 'Checking synchronization status…') status.textContent = payload.running ? 'Synchronization in progress…' : 'Ready. Save or close the Loom editor before updating.'
      if (payload.recovery === true && payload.running !== true) status.textContent = 'A previous update needs recovery review. Download the backup; further updates are blocked to preserve it.'
      if (record(payload.record) && typeof payload.record.branch === 'string' && typeof payload.record.commit === 'string' && typeof payload.record.syncedAt === 'string') {
        last.textContent = `Last synchronized: ${payload.record.branch} · ${payload.record.commit} · ${payload.record.syncedAt}`
      }
      if (operation.action === 'backup' && record(payload.backup)) {
        for (const oldUrl of urls) URL.revokeObjectURL(oldUrl)
        urls.clear()
        const url = URL.createObjectURL(new Blob([JSON.stringify(payload.backup, null, 2)], { type: 'application/json' }))
        urls.add(url)
        const link = document.createElement('a')
        link.href = url; link.download = 'fleuriste-qol-backup.json'
        root.append(link); link.click(); link.remove()
      }
    })
    const onUpdate = () => {
      if (busy) return
      setBusy(true); status.textContent = 'Synchronizing Fleuriste…'
      request('update')
    }
    const onBackup = () => request('backup')
    update.addEventListener('click', onUpdate); backup.addEventListener('click', onBackup)
    const deactivate = tab.onActivate(() => request('status'))
    const poll = setInterval(() => { if (busy) request('status') }, 5_000)
    request('status')
    return () => {
      disposed = true
      clearInterval(poll)
      for (const operation of pending.values()) clearTimeout(operation.timer)
      pending.clear()
      for (const url of urls) URL.revokeObjectURL(url)
      update.removeEventListener('click', onUpdate); backup.removeEventListener('click', onBackup)
      deactivate(); unsubscribe(); root.remove(); tab.destroy(); removeStyle()
    }
  },
}
