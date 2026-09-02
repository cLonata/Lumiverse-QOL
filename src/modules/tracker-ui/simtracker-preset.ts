import type { QoLModule } from '../../shared/module'
import preset from '../../../tracker-card-templates/clonata-qol.json'

const INSTALL_BUTTON_SELECTOR = '[data-lqol-install-simtracker-preset]'
const IMPORT_BUTTON_SELECTOR = '#sst-lumi-import'
const ACTIONS_SELECTOR = '#sst-lumi-panel .sst-lumi-actions'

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
 * SimTracker intentionally owns its settings and user-preset persistence.
 * The native import flow assigns the preset ID, selects it, and saves it, so
 * this module only downloads our owned preset and activates its stable control.
 */
export const simTrackerPresetModule: QoLModule = {
  setup() {
    const mountInstallButton = () => {
      const actions = document.querySelector<HTMLElement>(ACTIONS_SELECTOR)
      if (!actions || actions.querySelector(INSTALL_BUTTON_SELECTOR)) return

      const installButton = document.createElement('button')
      installButton.type = 'button'
      installButton.dataset.lqolInstallSimtrackerPreset = 'true'
      installButton.textContent = 'Install cLonata QOL Preset'
      installButton.title = 'Downloads the preset and opens SimTracker import. Select the downloaded file to install it.'
      installButton.addEventListener('click', () => {
        const importButton = document.querySelector<HTMLButtonElement>(IMPORT_BUTTON_SELECTOR)
        if (!importButton) return
        downloadPreset()
        importButton.click()
      })
      actions.appendChild(installButton)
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
