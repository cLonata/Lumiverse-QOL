import type { QoLModule } from '../../shared/module'
import type {
  SpindleAppMountHandle,
  SpindleAppMountOptions,
  SpindleInputBarActionHandle,
  SpindleInputBarActionOptions,
} from 'lumiverse-spindle-types'
import { trackerUiStyles } from './styles'

type TrackerAppMountOptions = Omit<SpindleAppMountOptions, 'position'> & {
  position: 'app-overlay'
}

type TrackerInputBarActionOptions = SpindleInputBarActionOptions & {
  tooltip: string
  placement: 'quick_toolbar'
}

const trackerIcon = `
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M4 6h16v12H4z" />
    <path d="M7 15l3-3 2 2 4-5" />
  </svg>
`

export const trackerUiModule: QoLModule = {
  setup(ctx) {
    const removeStyles = ctx.dom.addStyle(trackerUiStyles)
    // These host API fields are newer than lumiverse-spindle-types@0.1.9.
    const mountApp = ctx.ui.mountApp as unknown as (
      options: TrackerAppMountOptions,
    ) => SpindleAppMountHandle
    const mount = mountApp({
      className: 'lqol-tracker-overlay',
      position: 'app-overlay',
    })
    const panel = document.createElement('section')
    const title = document.createElement('h2')
    const message = document.createElement('p')

    panel.className = 'lqol-tracker-panel'
    panel.setAttribute('aria-label', 'Tracker')
    title.className = 'lqol-tracker-title'
    title.textContent = 'Tracker'
    message.className = 'lqol-tracker-message'
    message.textContent = 'Tracker integration is not connected yet.'
    panel.append(title, message)
    mount.root.appendChild(panel)

    let isOpen = false
    const setOpen = (open: boolean) => {
      isOpen = open
      mount.setVisible(open)
    }

    setOpen(false)

    const registerInputBarAction = ctx.ui.registerInputBarAction as unknown as (
      options: TrackerInputBarActionOptions,
    ) => SpindleInputBarActionHandle
    const action = registerInputBarAction({
      id: 'tracker-ui',
      label: 'Tracker',
      tooltip: 'Open tracker',
      placement: 'quick_toolbar',
      iconSvg: trackerIcon,
    })
    const removeActionListener = action.onClick(() => setOpen(!isOpen))
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    const onOverlayClick = (event: MouseEvent) => {
      if (event.target === mount.root) setOpen(false)
    }

    document.addEventListener('keydown', onKeyDown)
    mount.root.addEventListener('click', onOverlayClick)

    return () => {
      document.removeEventListener('keydown', onKeyDown)
      mount.root.removeEventListener('click', onOverlayClick)
      removeActionListener()
      action.destroy()
      mount.destroy()
      removeStyles()
    }
  },
}
