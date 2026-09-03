import type { QoLModule } from '../../shared/module'
import preset from '../../../tracker-card-templates/clonata-lumiverse-qol.json'

const INSTALL_BUTTON_SELECTOR = '[data-lqol-install-simtracker-preset]'
const IMPORT_BUTTON_SELECTOR = '#sst-lumi-import'
const ACTIONS_SELECTOR = '#sst-lumi-panel .sst-lumi-actions'
const TEMPLATE_SELECTOR = '#sst-lumi-template'
const PRESET_NAME = 'cLonata Lumiverse QOL'
const PRESET_ID = 'clonata-lumiverse-qol'
const PRESET_REVISION = 4
const PICKER_WINDOW_MS = 3_000

export type PresetProvisionStatus = 'ready' | 'installed' | 'upgrade-needed' | 'manual-import-required' | 'simtracker-unavailable' | 'error'
type UnknownRecord = Record<string, unknown>
type PresetUiState = 'install' | 'upgrade' | 'installed'
let provisionStatus: PresetProvisionStatus = 'simtracker-unavailable'

export const getSimTrackerPresetProvisionStatus = (): PresetProvisionStatus => provisionStatus

const asRecord = (value: unknown): UnknownRecord | null =>
  value && typeof value === 'object' && !Array.isArray(value) ? (value as UnknownRecord) : null

export const isClonataQolPreset = (value: unknown): boolean => {
  const candidate = asRecord(value)
  const extSettings = asRecord(candidate?.extSettings)
  return candidate?.templateName === PRESET_NAME && candidate.templateAuthor === 'cLonata' && extSettings?.clonataQolPreset === true
}

export const getClonataQolPresetRevision = (value: unknown): number | null => {
  if (!isClonataQolPreset(value)) return null
  const revision = Number(asRecord(asRecord(value)?.extSettings)?.clonataQolPresetRevision)
  return Number.isInteger(revision) && revision >= 0 ? revision : null
}

const bundledPresetText = JSON.stringify(preset, null, 2)

const downloadPreset = (): (() => void) => {
  const url = URL.createObjectURL(new Blob([bundledPresetText], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = `${PRESET_ID}.json`
  link.click()
  let revoked = false
  const revoke = () => {
    if (revoked) return
    revoked = true
    URL.revokeObjectURL(url)
  }
  const timer = window.setTimeout(revoke, 0)
  return () => {
    window.clearTimeout(timer)
    revoke()
  }
}

const getTemplateSelect = (): HTMLSelectElement | null => document.querySelector<HTMLSelectElement>(TEMPLATE_SELECTOR)
const isQolPresetOption = (option: HTMLOptionElement | null): option is HTMLOptionElement => option?.textContent?.trim() === PRESET_NAME
const getSelectedOption = (): HTMLOptionElement | null => getTemplateSelect()?.selectedOptions.item(0) ?? null

const optionRevision = (option: HTMLOptionElement | null): number | null => {
  if (!option) return null
  const revision = Number(option.dataset.clonataQolPresetRevision ?? option.dataset.clonataQolRevision)
  return Number.isInteger(revision) && revision >= 0 ? revision : null
}

const isExpectedPicker = (target: EventTarget | null, armedAt: number): target is HTMLInputElement => {
  if (!(target instanceof HTMLInputElement) || target.type !== 'file' || !target.isConnected || Date.now() - armedAt > PICKER_WINDOW_MS) return false
  const hidden = target.hidden || target.style.display === 'none' || window.getComputedStyle(target).display === 'none'
  const acceptsJson = !target.accept || target.accept.split(',').some((value) => ['application/json', '.json', 'application/*'].includes(value.trim().toLowerCase()))
  return hidden && acceptsJson
}

/** Uses only Lumiverse's normal hidden upload input and SimTracker's normal import button. */
const armNativeImport = (onFallback: () => void): (() => void) | null => {
  const importButton = document.querySelector<HTMLButtonElement>(IMPORT_BUTTON_SELECTOR)
  if (!importButton) return null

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
  return cleanup
}

export const simTrackerPresetModule: QoLModule = {
  setup(ctx) {
    let attemptedAutomaticImport = false
    let importPending = false
    let importedFromTemplateId: string | null = null
    let recordedRevision: number | null = null
    let recordedTemplateId: string | null = null
    let provisioningRecordLoaded = false
    let fallbackDownloaded = false
    let loggedReady = false
    let importCleanup: (() => void) | null = null
    let cleanupDownloadedPreset: (() => void) | null = null
    let mountInstallTimer: number | null = null

    const persistReady = (option: HTMLOptionElement) => {
      provisionStatus = 'ready'
      recordedRevision = PRESET_REVISION
      recordedTemplateId = option.value
      ctx.sendToBackend({ type: 'simtracker_preset_provisioned', record: {
        simTrackerPresetName: PRESET_NAME,
        simTrackerPresetRevision: PRESET_REVISION,
        simTrackerTemplateId: option.value,
        provisionedByQolVersion: '0.1.10',
      } })
      if (!loggedReady) {
        loggedReady = true
        console.info(`[Lumiverse QoL] SimTracker preset ready: ${PRESET_NAME} r${PRESET_REVISION}`)
      }
    }

    const getUiState = (): PresetUiState => {
      const selected = getSelectedOption()
      const selectedRevision = optionRevision(selected)
      if (isQolPresetOption(selected)) {
        if (selectedRevision !== null) return selectedRevision >= PRESET_REVISION ? 'installed' : 'upgrade'
        if (selected.value === recordedTemplateId && recordedRevision !== null) return recordedRevision >= PRESET_REVISION ? 'installed' : 'upgrade'
        // A selected duplicate is a QOL preset by its native visible option.
        // Without a matching marker record, do not auto-import another copy.
        return 'upgrade'
      }
      const hasNamedOption = Array.from(getTemplateSelect()?.options ?? []).some(isQolPresetOption)
      return hasNamedOption ? 'upgrade' : 'install'
    }

    const finishImportIfSelected = () => {
      if (!importPending) return false
      const selected = getSelectedOption()
      if (!isQolPresetOption(selected) || selected.value === importedFromTemplateId) return false
      importPending = false
      importedFromTemplateId = null
      persistReady(selected)
      return true
    }

    const startImport = () => {
      if (importPending) return
      if (!document.querySelector<HTMLButtonElement>(IMPORT_BUTTON_SELECTOR)) {
        provisionStatus = 'error'
        mountInstallButton()
        return
      }
      importPending = true
      importedFromTemplateId = getTemplateSelect()?.value ?? null
      provisionStatus = 'manual-import-required'
      importCleanup = armNativeImport(() => {
        importPending = false
        provisionStatus = 'manual-import-required'
        if (!fallbackDownloaded) {
          fallbackDownloaded = true
          cleanupDownloadedPreset = downloadPreset()
        }
        mountInstallButton()
      })
      if (!importCleanup) {
        importPending = false
        provisionStatus = 'error'
        mountInstallButton()
      }
    }

    const mountInstallButton = () => {
      const actions = document.querySelector<HTMLElement>(ACTIONS_SELECTOR)
      if (!actions) {
        provisionStatus = 'simtracker-unavailable'
        return
      }
      if (!provisioningRecordLoaded) return

      finishImportIfSelected()
      const uiState = getUiState()
      const button = actions.querySelector<HTMLButtonElement>(INSTALL_BUTTON_SELECTOR) ?? document.createElement('button')
      if (!button.isConnected) {
        button.type = 'button'
        button.dataset.lqolInstallSimtrackerPreset = 'true'
        button.addEventListener('click', startImport)
        actions.appendChild(button)
      }
      if (uiState === 'installed') {
        provisionStatus = 'installed'
        const installedLabel = `${PRESET_NAME} r${PRESET_REVISION} installed ✓`
        if (button.textContent !== installedLabel) button.textContent = installedLabel
        button.disabled = true
        button.title = `The selected ${PRESET_NAME} preset is revision ${PRESET_REVISION}.`
        return
      }

      button.disabled = importPending
      const actionLabel = uiState === 'upgrade' ? `Upgrade ${PRESET_NAME} to r${PRESET_REVISION}` : `Install ${PRESET_NAME}`
      if (button.textContent !== actionLabel) button.textContent = actionLabel
      button.title = importPending ? 'Importing through SimTracker…' : `Imports the bundled preset through SimTracker's native Import Preset flow.`
      provisionStatus = uiState === 'upgrade' ? 'upgrade-needed' : 'ready'

      // Preserve first-install provisioning, but never auto-upgrade an older
      // preset: SimTracker creates a new timestamped preset for each import.
      if (uiState === 'install' && !attemptedAutomaticImport) {
        attemptedAutomaticImport = true
        startImport()
      }
    }

    const removeProvisioningRecordListener = ctx.onBackendMessage((payload) => {
      const message = asRecord(payload)
      if (message?.type !== 'simtracker_preset_provisioning_record') return
      const record = asRecord(message.record)
      const revision = Number(record?.simTrackerPresetRevision)
      recordedRevision = Number.isInteger(revision) && revision >= 0 ? revision : null
      recordedTemplateId = typeof record?.simTrackerTemplateId === 'string' ? record.simTrackerTemplateId : null
      provisioningRecordLoaded = true
      if (mountInstallTimer !== null) window.clearTimeout(mountInstallTimer)
      mountInstallTimer = window.setTimeout(() => {
        mountInstallTimer = null
        mountInstallButton()
      }, 0)
    })
    ctx.sendToBackend({ type: 'simtracker_preset_provisioning_get' })

    const observer = new MutationObserver(mountInstallButton)
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['selected', 'value'], childList: true, subtree: true })
    document.addEventListener('change', mountInstallButton, true)
    mountInstallButton()

    return () => {
      observer.disconnect()
      importCleanup?.()
      cleanupDownloadedPreset?.()
      if (mountInstallTimer !== null) window.clearTimeout(mountInstallTimer)
      document.removeEventListener('change', mountInstallButton, true)
      removeProvisioningRecordListener()
      document.querySelectorAll<HTMLElement>(INSTALL_BUTTON_SELECTOR).forEach((button) => button.remove())
    }
  },
}
