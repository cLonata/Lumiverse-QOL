import type { QoLModule } from '../../shared/module'
import preset from '../../../tracker-card-templates/clonata-lumiverse-qol.json'

const INSTALL_BUTTON_SELECTOR = '[data-lqol-install-simtracker-preset]'
const IMPORT_BUTTON_SELECTOR = '#sst-lumi-import'
const ACTIONS_SELECTOR = '#sst-lumi-panel .sst-lumi-actions'
const TEMPLATE_SELECTOR = '#sst-lumi-template'
const PRESET_NAME = 'cLonata Lumiverse QOL'
const PRESET_AUTHOR = 'cLonata'
const PRESET_ID = 'clonata-lumiverse-qol'
const PRESET_REVISION = 4
const PICKER_WINDOW_MS = 3_000

export type PresetProvisionStatus = 'ready' | 'installed' | 'upgrade-needed' | 'manual-import-required' | 'simtracker-unavailable' | 'error'
type UnknownRecord = Record<string, unknown>
let provisionStatus: PresetProvisionStatus = 'simtracker-unavailable'

export const getSimTrackerPresetProvisionStatus = (): PresetProvisionStatus => provisionStatus

const asRecord = (value: unknown): UnknownRecord | null =>
  value && typeof value === 'object' && !Array.isArray(value) ? (value as UnknownRecord) : null

export const isClonataQolPreset = (value: unknown): boolean => {
  const candidate = asRecord(value)
  const extSettings = asRecord(candidate?.extSettings)
  return candidate?.templateName === PRESET_NAME && candidate.templateAuthor === PRESET_AUTHOR && extSettings?.clonataQolPreset === true
}

export const getClonataQolPresetRevision = (value: unknown): number | null => {
  if (!isClonataQolPreset(value)) return null
  const revision = Number(asRecord(asRecord(value)?.extSettings)?.clonataQolPresetRevision)
  return Number.isInteger(revision) && revision >= 0 ? revision : null
}

const bundledPresetText = JSON.stringify(preset, null, 2)

const downloadPreset = () => {
  const url = URL.createObjectURL(new Blob([bundledPresetText], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = `${PRESET_ID}.json`
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 0)
}

const matchingPresetOption = (): HTMLOptionElement | null => {
  const select = document.querySelector<HTMLSelectElement>(TEMPLATE_SELECTOR)
  return select ? Array.from(select.options).find((option) => option.textContent?.trim() === PRESET_NAME) ?? null : null
}

const isExpectedPicker = (target: EventTarget | null, armedAt: number): target is HTMLInputElement => {
  if (!(target instanceof HTMLInputElement) || target.type !== 'file' || !target.isConnected || Date.now() - armedAt > PICKER_WINDOW_MS) return false
  const hidden = target.hidden || target.style.display === 'none' || window.getComputedStyle(target).display === 'none'
  const acceptsJson = !target.accept || target.accept.split(',').some((value) => ['application/json', '.json', 'application/*'].includes(value.trim().toLowerCase()))
  return hidden && acceptsJson
}

/** Uses only Lumiverse's normal hidden upload input and SimTracker's normal import button. */
const armNativeImport = (onFallback: () => void): boolean => {
  const importButton = document.querySelector<HTMLButtonElement>(IMPORT_BUTTON_SELECTOR)
  if (!importButton) return false

  const armedAt = Date.now()
  let armed = true
  let intercepted = false
  const cleanup = () => {
    if (!armed) return
    armed = false
    document.removeEventListener('click', intercept, true)
    window.clearTimeout(timeout)
  }
  const intercept = (event: MouseEvent) => {
    if (!armed || !isExpectedPicker(event.target, armedAt)) return
    intercepted = true
    // Suppress only the expected generated picker. Unsupported injection falls
    // back without exposing a chooser from this automatic attempt.
    event.preventDefault()
    try {
      const transfer = new DataTransfer()
      transfer.items.add(new File([bundledPresetText], `${PRESET_ID}.json`, { type: 'application/json' }))
      event.target.files = transfer.files
      event.target.dispatchEvent(new Event('change', { bubbles: true }))
    } catch (error) {
      console.warn('[Lumiverse QoL] SimTracker preset injection is unavailable; manual import is required.', error)
      onFallback()
    } finally {
      cleanup()
    }
  }
  const timeout = window.setTimeout(() => {
    if (!intercepted) {
      console.warn('[Lumiverse QoL] SimTracker preset picker was not found; manual import is required.')
      onFallback()
    }
    cleanup()
  }, PICKER_WINDOW_MS)

  document.addEventListener('click', intercept, true)
  importButton.click()
  return true
}

export const simTrackerPresetModule: QoLModule = {
  setup(ctx) {
    let attemptedAutomaticImport = false
    let attemptedExistingSelection = false
    let loggedReady = false
    let selectionTimer: number | null = null
    let recordedRevision: number | null = null
    let provisioningRecordLoaded = false

    const removeProvisioningRecordListener = ctx.onBackendMessage((payload) => {
      const message = asRecord(payload)
      if (message?.type !== 'simtracker_preset_provisioning_record') return
      const record = asRecord(message.record)
      recordedRevision = Number.isInteger(Number(record?.simTrackerPresetRevision)) ? Number(record?.simTrackerPresetRevision) : null
      provisioningRecordLoaded = true
      window.setTimeout(mountInstallButton, 0)
    })
    ctx.sendToBackend({ type: 'simtracker_preset_provisioning_get' })

    const persistReady = (option: HTMLOptionElement) => {
      provisionStatus = 'ready'
      ctx.sendToBackend({
        type: 'simtracker_preset_provisioned',
        record: {
          simTrackerPresetName: PRESET_NAME,
          simTrackerPresetRevision: PRESET_REVISION,
          simTrackerTemplateId: option.value,
          provisionedByQolVersion: '0.1.9',
        },
      })
      if (!loggedReady) {
        loggedReady = true
        console.info(`[Lumiverse QoL] SimTracker preset ready: ${PRESET_NAME} r${PRESET_REVISION}`)
      }
    }

    const checkImportedSelection = () => {
      const option = matchingPresetOption()
      const select = document.querySelector<HTMLSelectElement>(TEMPLATE_SELECTOR)
      if (!option || select?.value !== option.value) return false
      if (recordedRevision !== null && recordedRevision < PRESET_REVISION) {
        provisionStatus = 'upgrade-needed'
        return true
      }
      persistReady(option)
      return true
    }

    const selectAndSave = (option: HTMLOptionElement) => {
      const select = document.querySelector<HTMLSelectElement>(TEMPLATE_SELECTOR)
      if (!select) return
      select.value = option.value
      select.dispatchEvent(new Event('change', { bubbles: true }))
      document.querySelector<HTMLButtonElement>('#sst-lumi-save')?.click()
    }

    const mountInstallButton = () => {
      const actions = document.querySelector<HTMLElement>(ACTIONS_SELECTOR)
      if (!actions) {
        provisionStatus = 'simtracker-unavailable'
        return
      }
      if (!provisioningRecordLoaded) return
      if (!actions.querySelector(INSTALL_BUTTON_SELECTOR)) {
        const installButton = document.createElement('button')
        installButton.type = 'button'
        installButton.dataset.lqolInstallSimtrackerPreset = 'true'
        installButton.textContent = `Install ${PRESET_NAME} Preset`
        installButton.title = 'Downloads the bundled preset and opens SimTracker’s native import picker.'
        installButton.addEventListener('click', () => {
          const importButton = document.querySelector<HTMLButtonElement>(IMPORT_BUTTON_SELECTOR)
          if (!importButton) {
            provisionStatus = 'error'
            return
          }
          downloadPreset()
          importButton.click()
        })
        actions.appendChild(installButton)
      }

      if (checkImportedSelection()) return
      const existing = matchingPresetOption()
      if (existing) {
        if (!attemptedExistingSelection) {
          attemptedExistingSelection = true
          selectAndSave(existing)
          window.setTimeout(checkImportedSelection, 0)
          return
        }
        // Upstream generates and appends a timestamp ID for every import; do
        // not create duplicates until it offers a native replacement API.
        provisionStatus = recordedRevision !== null && recordedRevision < PRESET_REVISION ? 'upgrade-needed' : 'ready'
        return
      }
      if (attemptedAutomaticImport) return
      attemptedAutomaticImport = true
      provisionStatus = 'manual-import-required'
      const started = armNativeImport(() => { provisionStatus = 'manual-import-required' })
      if (!started) {
        provisionStatus = 'error'
        return
      }
      selectionTimer = window.setInterval(() => {
        if (checkImportedSelection() && selectionTimer !== null) {
          window.clearInterval(selectionTimer)
          selectionTimer = null
          provisionStatus = 'installed'
        }
      }, 50)
      window.setTimeout(() => {
        if (selectionTimer !== null) {
          window.clearInterval(selectionTimer)
          selectionTimer = null
        }
      }, PICKER_WINDOW_MS + 1_000)
    }

    const observer = new MutationObserver(mountInstallButton)
    observer.observe(document.documentElement, { childList: true, subtree: true })
    mountInstallButton()

    return () => {
      observer.disconnect()
      removeProvisioningRecordListener()
      if (selectionTimer !== null) window.clearInterval(selectionTimer)
      document.querySelectorAll<HTMLElement>(INSTALL_BUTTON_SELECTOR).forEach((button) => button.remove())
    }
  },
}
