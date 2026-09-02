import type { QoLModule } from '../../shared/module'
import preset from '../../../tracker-card-templates/clonata-qol.json'

const INSTALL_BUTTON_SELECTOR = '[data-lqol-install-simtracker-preset]'
const IMPORT_BUTTON_SELECTOR = '#sst-lumi-import'
const ACTIONS_SELECTOR = '#sst-lumi-panel .sst-lumi-actions'
const PRESET_NAME = 'cLonata QOL'
const PRESET_AUTHOR = 'cLonata'

export type PresetProvisionStatus =
  | 'ready'
  | 'installed'
  | 'upgrade-needed'
  | 'manual-import-required'
  | 'simtracker-unavailable'
  | 'error'

type UnknownRecord = Record<string, unknown>

let provisionStatus: PresetProvisionStatus = 'simtracker-unavailable'

export const getSimTrackerPresetProvisionStatus = (): PresetProvisionStatus => provisionStatus

const asRecord = (value: unknown): UnknownRecord | null =>
  value && typeof value === 'object' && !Array.isArray(value) ? (value as UnknownRecord) : null

/** Identifies our preset by its author-controlled metadata, never its display name alone. */
export const isClonataQolPreset = (value: unknown): boolean => {
  const candidate = asRecord(value)
  const extSettings = asRecord(candidate?.extSettings)
  if (!candidate || !extSettings) return false
  const legacyMarker = asRecord(extSettings.clonataQolPreset)

  return (
    candidate.templateName === PRESET_NAME &&
    candidate.templateAuthor === PRESET_AUTHOR &&
    (extSettings.clonataQolPreset === true || Number.isInteger(Number(legacyMarker?.revision)))
  )
}

export const getClonataQolPresetRevision = (value: unknown): number | null => {
  if (!isClonataQolPreset(value)) return null
  const extSettings = asRecord(asRecord(value)?.extSettings)
  const explicitRevision = Number(extSettings?.clonataQolPresetRevision)
  if (Number.isInteger(explicitRevision) && explicitRevision >= 0) return explicitRevision

  const legacyRevision = Number(asRecord(extSettings?.clonataQolPreset)?.revision)
  return Number.isInteger(legacyRevision) && legacyRevision >= 0 ? legacyRevision : null
}

const downloadPreset = () => {
  const blob = new Blob([JSON.stringify(preset, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = 'clonata-qol-preset.json'
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 0)
}

/**
 * Compatibility bridge for current upstream SimTracker (main, inspected for v0.1.5):
 * #sst-lumi-import has no HTML file input. Its click handler calls the private
 * Spindle ctx.uploads.pickFile(), reads file.bytes through TextDecoder, and sends
 * { type: 'import_preset_file', fileName, text } to its own backend. The backend
 * parses the JSON, appends a timestamp-ID user preset, sets templateId to it,
 * saves its config, emits a refreshed `config` event (which rebuilds the template
 * select), then emits import_result. Therefore DataTransfer/File automation cannot
 * reach the existing handler, and this extension must not imitate its backend path.
 * Native import already selects and persists the imported preset; Save Settings is
 * only required after a later template-select change.
 */
export const simTrackerPresetModule: QoLModule = {
  setup() {
    let loggedManualFallback = false

    const mountInstallButton = () => {
      const actions = document.querySelector<HTMLElement>(ACTIONS_SELECTOR)
      if (!actions) {
        provisionStatus = 'simtracker-unavailable'
        return
      }
      if (!actions.querySelector(INSTALL_BUTTON_SELECTOR)) {
        const installButton = document.createElement('button')
        installButton.type = 'button'
        installButton.dataset.lqolInstallSimtrackerPreset = 'true'
        installButton.textContent = 'Install cLonata QOL Preset'
        installButton.title = 'Downloads the preset and opens SimTracker’s native import picker. Select the downloaded file to install and select it.'
        installButton.addEventListener('click', () => {
          const importButton = document.querySelector<HTMLButtonElement>(IMPORT_BUTTON_SELECTOR)
          if (!importButton) {
            provisionStatus = 'error'
            return
          }
          downloadPreset()
          // Preserve v0.1.4's user-gesture-driven native import route.
          importButton.click()
        })
        actions.appendChild(installButton)
      }

      // SimTracker does not expose userPresets, extSettings, import completion,
      // or its frontend context across extensions. Its select options contain only
      // id and visible name, so using them would violate ownership-safe detection.
      provisionStatus = 'manual-import-required'
      if (!loggedManualFallback) {
        loggedManualFallback = true
        console.info('[Lumiverse QoL] SimTracker preset import requires its native file picker; use “Install cLonata QOL Preset”.')
      }
    }

    const observer = new MutationObserver(mountInstallButton)
    observer.observe(document.documentElement, { childList: true, subtree: true })
    mountInstallButton()

    return () => {
      observer.disconnect()
      document.querySelectorAll<HTMLElement>(INSTALL_BUTTON_SELECTOR).forEach((button) => button.remove())
    }
  },
}
