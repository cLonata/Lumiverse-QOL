import type { QoLModule } from '../../shared/module'
import type {
  SpindleAppMountHandle,
  SpindleAppMountOptions,
} from 'lumiverse-spindle-types'
import { trackerUiStyles } from './styles'
import { createSimTrackerBridge, type SimTrackerSnapshot } from './simtracker-bridge'
import {
  createSimTrackerProcessingObserver,
  type SimTrackerProcessingState,
} from './simtracker-processing'

type TrackerAppMountOptions = Omit<SpindleAppMountOptions, 'position'> & {
  position: 'app-overlay'
}

const trackerIcon = '◇'
const DEBUG_GLOBAL = '__LUMIVERSE_QOL_DEBUG__'

type TrackerDebugSnapshot = {
  characterName: string | null
  isClonataQolPreset: boolean
  sourceTrackerId: string | null
  sourceConnected: boolean
  hidden: boolean
  rawAvailable: boolean
  presetRevision: number
  processing: SimTrackerProcessingState
  sourceHiddenByClass: boolean
  sourceMatchesQolMarker: boolean
  mirrorCount: number
  visibleSourceCount: number
  mirrorHiddenBySourceClass: boolean
}

const getAccessibleName = (element: Element) =>
  element.getAttribute('aria-label') ?? element.getAttribute('title') ?? ''

const cleanDisplayName = (value: string | null | undefined): string | null => {
  const name = value?.replace(/\s+/g, ' ').trim()
  if (!name || name.length > 80) return null
  if (/^(assistant|character|user|persona|message|chat|tracker|you|me|unknown)$/i.test(name)) return null
  return name
}

const isVisible = (element: HTMLElement): boolean => {
  if (element.hidden || element.getAttribute('aria-hidden') === 'true') return false
  const style = window.getComputedStyle(element)
  return style.display !== 'none' && style.visibility !== 'hidden'
}

export const resolveAccessibleChatName = (): string | null => {
  const chatLabel = Array.from(document.querySelectorAll('[aria-label], [title]'))
    .map(getAccessibleName)
    .find((label) => /^chat with .+/i.test(label))
  return cleanDisplayName(chatLabel?.replace(/^chat with\s+/i, ''))
}

export const resolveHeaderCharacterName = (): string | null => {
  const nativeHeaders = document.querySelectorAll<HTMLElement>('[role="main"] > header h1, main > header h1')
  for (const header of nativeHeaders) {
    if (
      !header.closest(
        '.sst-message-tracker-host, #silly-sim-tracker-container, .clonata-qol-tracker, .nw-tracker, .lqol-tracker-content, .lqol-tracker-panel',
      )
    ) {
      const name = cleanDisplayName(header.innerText)
      if (name) return name
    }
  }
  return null
}

const getMessageAuthorName = (message: HTMLElement): string | null => {
  const metadataName = [
    'data-author-name',
    'data-message-author-name',
    'data-character-name',
    'data-sender-name',
  ]
    .map((attribute) => message.getAttribute(attribute))
    .find((name) => cleanDisplayName(name))
  const cleanMetadataName = cleanDisplayName(metadataName)
  if (cleanMetadataName) return cleanMetadataName

  // Lumiverse message cards expose the author avatar with displayName as its alt text.
  return cleanDisplayName(message.querySelector<HTMLImageElement>('img[alt]')?.alt)
}

export const resolveMessageAuthorName = (): string | null => {
  const messages = Array.from(
    document.querySelectorAll<HTMLElement>(
      '[data-component="MinimalMessage"][data-part="character"], [data-component="MinimalMessage"][data-part="streaming"]',
    ),
  )

  for (const message of messages.reverse()) {
    if (!isVisible(message)) continue
    const authorName = getMessageAuthorName(message)
    if (authorName) return authorName
  }

  return null
}

export const resolveActiveCharacterName = (simTrackerCharacterName: string | null = null): string =>
  simTrackerCharacterName ??
  resolveAccessibleChatName() ??
  resolveHeaderCharacterName() ??
  resolveMessageAuthorName() ??
  'Tracker'

const findExtrasButton = (): HTMLButtonElement | null => {
  const buttons = Array.from(document.querySelectorAll<HTMLButtonElement>('button'))
  return (
    buttons.find((button) => button.title === 'Extras') ??
    buttons.find((button) => getAccessibleName(button) === 'Extras') ??
    null
  )
}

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
    const content = document.createElement('div')
    const bridge = createSimTrackerBridge()
    const processing = createSimTrackerProcessingObserver()

    panel.className = 'lqol-tracker-panel'
    panel.setAttribute('aria-label', 'Tracker')
    title.className = 'lqol-tracker-title'
    title.textContent = 'Tracker'
    message.className = 'lqol-tracker-message'
    content.className = 'lqol-tracker-content'
    panel.append(title, message, content)
    mount.root.appendChild(panel)

    let isOpen = false
    let trackerButton: HTMLButtonElement | null = null
    const hiddenSourceHosts = new Set<HTMLElement>()
    let mountFrame: number | null = null
    let positionFrame: number | null = null
    let lastCapturedRoot: HTMLElement | null = null
    let lastCapturedSignature: string | null = null
    let lastResolvedCharacterName: string | null = null

    const resolveToolbarCharacterName = (snapshot: SimTrackerSnapshot): string => {
      const characterName =
        cleanDisplayName(snapshot.characterName) ??
        resolveAccessibleChatName() ??
        resolveHeaderCharacterName() ??
        resolveMessageAuthorName()
      if (characterName) {
        lastResolvedCharacterName = characterName
        return characterName
      }
      return lastResolvedCharacterName ?? 'Tracker'
    }

    const getRaw = (): string | null => content.querySelector<HTMLElement>('.clonata-qol-raw-pre')?.textContent ?? null
    const copyRaw = async (raw: string): Promise<boolean> => {
      try {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(raw)
          return true
        }
      } catch {
        // Fall back to the legacy selection path below.
      }

      const textarea = document.createElement('textarea')
      textarea.value = raw
      textarea.setAttribute('readonly', '')
      textarea.style.position = 'fixed'
      textarea.style.opacity = '0'
      document.body.appendChild(textarea)
      textarea.select()
      const copied = document.execCommand('copy')
      textarea.remove()
      return copied
    }

    const addRawCopyButtons = (root: HTMLElement) => {
      root.querySelectorAll<HTMLElement>('.clonata-qol-raw').forEach((rawSection) => {
        const summary = rawSection.querySelector('summary')
        if (!summary || summary.querySelector('.clonata-qol-raw-copy')) return

        const button = document.createElement('button')
        button.type = 'button'
        button.className = 'clonata-qol-raw-copy'
        button.textContent = 'Copy'
        button.addEventListener('click', async (event) => {
          event.preventDefault()
          event.stopPropagation()
          const raw = rawSection.querySelector<HTMLElement>('.clonata-qol-raw-pre')?.textContent
          if (raw === null || raw === undefined) return
          if (await copyRaw(raw)) {
            button.textContent = 'Copied'
            window.setTimeout(() => {
              if (button.isConnected) button.textContent = 'Copy'
            }, 1_500)
          }
        })
        summary.appendChild(button)
      })
    }

    const debug = {
      getTrackerRaw: getRaw,
      getTrackerParsed: (): unknown | null => {
        const raw = getRaw()
        if (raw === null) return null
        try {
          return JSON.parse(raw)
        } catch {
          return null
        }
      },
      getTrackerSnapshot: (): TrackerDebugSnapshot => {
        const snapshot = bridge.getSnapshot()
        return {
          characterName: snapshot.characterName,
          isClonataQolPreset: snapshot.isClonataQolPreset,
          sourceTrackerId: snapshot.root?.getAttribute('data-sst-tracker-id') || snapshot.root?.getAttribute('data-tracker-id') || snapshot.root?.id || snapshot.host?.id || null,
          sourceConnected: snapshot.root?.isConnected ?? false,
          hidden: snapshot.host?.classList.contains('lqol-tracker-source-hidden') ?? false,
          rawAvailable: getRaw() !== null,
          presetRevision: 4,
          processing: processing.getDiagnostics(),
          sourceHiddenByClass: snapshot.host?.classList.contains('lqol-tracker-source-hidden') ?? false,
          sourceMatchesQolMarker: !!snapshot.host?.querySelector('[data-clonata-qol-tracker="true"]'),
          mirrorCount: content.querySelectorAll('[data-lqol-tracker-mirror="true"]').length,
          visibleSourceCount: Array.from(document.querySelectorAll<HTMLElement>('.sst-message-tracker-host:has([data-clonata-qol-tracker="true"])'))
            .filter((host) => !host.closest('.lqol-tracker-content') && isVisible(host)).length,
          mirrorHiddenBySourceClass: !!content.querySelector('.lqol-tracker-mirror.lqol-tracker-source-hidden, [data-lqol-tracker-mirror="true"].lqol-tracker-source-hidden'),
        }
      },
    }
    const debugWindow = window as typeof window & { [DEBUG_GLOBAL]?: typeof debug }
    debugWindow[DEBUG_GLOBAL] = debug

    const sanitizeClone = (root: HTMLElement): HTMLElement => {
      const clone = root.cloneNode(true) as HTMLElement
      clone.classList.remove('lqol-tracker-source-hidden')
      clone.querySelectorAll('.lqol-tracker-source-hidden').forEach((element) => {
        element.classList.remove('lqol-tracker-source-hidden')
      })
      clone.dataset.lqolTrackerMirror = 'true'
      clone.querySelectorAll('script').forEach((script) => script.remove())
      ;[clone, ...clone.querySelectorAll<HTMLElement>('*')].forEach((element) => {
        element.removeAttribute('id')
        Array.from(element.attributes).forEach((attribute) => {
          if (attribute.name.toLowerCase().startsWith('on')) element.removeAttribute(attribute.name)
        })
      })
      return clone
    }

    const hideSourceHost = (host: HTMLElement) => {
      host.classList.add('lqol-tracker-source-hidden')
      hiddenSourceHosts.add(host)
    }

    const restoreSourceHost = (host: HTMLElement) => {
      host.classList.remove('lqol-tracker-source-hidden')
      hiddenSourceHosts.delete(host)
    }

    const restoreHiddenSources = () => {
      hiddenSourceHosts.forEach((host) => host.classList.remove('lqol-tracker-source-hidden'))
      hiddenSourceHosts.clear()
    }

    const renderSnapshot = (snapshot: SimTrackerSnapshot) => {
      if (!snapshot.isClonataQolPreset) {
        lastCapturedRoot = null
        lastCapturedSignature = null
      }
      if (!snapshot.root) {
        title.hidden = false
        message.textContent = 'No SimTracker state available yet.'
        content.replaceChildren()
        return
      }

      let clone: HTMLElement
      try {
        clone = sanitizeClone(snapshot.root)
      } catch {
        title.hidden = false
        message.textContent = 'Tracker mirror could not be created.'
        content.replaceChildren()
        return
      }

      title.hidden = snapshot.isClonataQolPreset
      message.textContent = ''
      content.replaceChildren(clone)
      addRawCopyButtons(clone)

      if (snapshot.isClonataQolPreset && snapshot.signature && (snapshot.root !== lastCapturedRoot || snapshot.signature !== lastCapturedSignature)) {
        lastCapturedRoot = snapshot.root
        lastCapturedSignature = snapshot.signature
        const characterName = snapshot.characterName ?? 'Tracker'
        const time = clone.querySelector<HTMLElement>('.clonata-qol-time')?.innerText?.trim() || 'Unknown time'
        console.info(`[Lumiverse QoL] Tracker captured: ${characterName} @ ${time}`)
      }

      // The stylesheet suppresses marked cLonata hosts immediately. Retain
      // this class fallback across updates; never unhide a previous source
      // merely because SimTracker is replacing or rebuilding a tracker.
      if (snapshot.host && clone.isConnected) {
        if (snapshot.isClonataQolPreset) hideSourceHost(snapshot.host)
        else restoreSourceHost(snapshot.host)
      }
    }

    const positionPanel = () => {
      if (!isOpen || !trackerButton?.isConnected) return

      const margin = 16
      const buttonRect = trackerButton.getBoundingClientRect()
      const isMobile = window.innerWidth <= 600
      const width = Math.min(isMobile ? window.innerWidth - margin * 2 : 440, window.innerWidth - margin * 2)

      panel.style.width = `${Math.max(0, width)}px`
      const left = Math.max(margin, Math.min(buttonRect.right - width, window.innerWidth - width - margin))
      const gap = 8
      const availableAbove = Math.max(0, buttonRect.top - margin - gap)
      const maxHeight = Math.min(window.innerHeight * 0.65, availableAbove)

      panel.style.left = `${left}px`
      panel.style.top = 'auto'
      panel.style.bottom = `${window.innerHeight - buttonRect.top + gap}px`
      panel.style.maxHeight = `${maxHeight}px`
    }

    const setOpen = (open: boolean) => {
      isOpen = open
      mount.setVisible(open)
      trackerButton?.classList.toggle('lqol-tracker-button--active', open)
      trackerButton?.setAttribute('aria-pressed', String(open))
      if (open) {
        renderSnapshot(bridge.getSnapshot())
        queuePosition()
      }
    }

    setOpen(false)
    renderSnapshot(bridge.getSnapshot())

    const mountTrackerButton = () => {
      const extrasButton = findExtrasButton()
      if (!extrasButton?.parentElement) return

      const buttons = document.querySelectorAll<HTMLButtonElement>('[data-lqol-tracker-button]')
      buttons.forEach((button) => {
        if (button !== trackerButton) button.remove()
      })

      if (!trackerButton) {
        trackerButton = document.createElement('button')
        trackerButton.type = 'button'
        trackerButton.className = 'lqol-tracker-button'
        trackerButton.dataset.lqolTrackerButton = 'true'
        trackerButton.setAttribute('aria-label', 'Open tracker')
        trackerButton.setAttribute('aria-busy', 'false')
        trackerButton.setAttribute('aria-pressed', 'false')
        trackerButton.addEventListener('click', () => setOpen(!isOpen))
        trackerButton.innerHTML = '<span class="lqol-tracker-button-icon" aria-hidden="true"></span><span class="lqol-tracker-button-label"></span>'
      }

      const label = trackerButton.querySelector('.lqol-tracker-button-label')
      const icon = trackerButton.querySelector<HTMLElement>('.lqol-tracker-button-icon')
      const processingState = processing.getState()
      const characterName = resolveToolbarCharacterName(bridge.getSnapshot())
      if (processingState.active) {
        if (label && label.textContent !== 'Generating tracker...') label.textContent = 'Generating tracker...'
        icon?.classList.add('lqol-tracker-button-icon--processing')
        if (icon) icon.textContent = ''
        trackerButton.setAttribute('aria-label', 'Generating tracker')
        trackerButton.setAttribute('aria-busy', 'true')
      } else {
        if (label && label.textContent !== characterName) label.textContent = characterName
        icon?.classList.remove('lqol-tracker-button-icon--processing')
        if (icon && icon.textContent !== trackerIcon) icon.textContent = trackerIcon
        trackerButton.setAttribute('aria-label', `Open ${characterName} tracker`)
        trackerButton.setAttribute('aria-busy', 'false')
      }

      if (trackerButton.previousElementSibling !== extrasButton) {
        extrasButton.insertAdjacentElement('afterend', trackerButton)
      }

      trackerButton.classList.toggle('lqol-tracker-button--active', isOpen)
      trackerButton.setAttribute('aria-pressed', String(isOpen))
      positionPanel()
    }

    const queueButtonMount = () => {
      if (mountFrame !== null) return
      mountFrame = requestAnimationFrame(() => {
        mountFrame = null
        mountTrackerButton()
      })
    }

    const queuePosition = () => {
      if (positionFrame !== null) return
      positionFrame = requestAnimationFrame(() => {
        positionFrame = null
        positionPanel()
      })
    }

    const observer = new MutationObserver(queueButtonMount)
    observer.observe(document.documentElement, { childList: true, subtree: true })
    queueButtonMount()

    const unsubscribeBridge = bridge.subscribe((snapshot) => {
      queueButtonMount()
      renderSnapshot(snapshot)
      if (isOpen) {
        queuePosition()
      }
    })
    const unsubscribeProcessing = processing.subscribe(queueButtonMount)

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    const onDocumentClick = (event: MouseEvent) => {
      const target = event.target as Node | null
      if (isOpen && target && !panel.contains(target) && !trackerButton?.contains(target)) setOpen(false)
    }

    document.addEventListener('keydown', onKeyDown)
    document.addEventListener('click', onDocumentClick, true)
    content.addEventListener('toggle', queuePosition, true)
    window.addEventListener('resize', queuePosition)
    window.addEventListener('scroll', queuePosition, true)

    return () => {
      observer.disconnect()
      unsubscribeBridge()
      unsubscribeProcessing()
      bridge.destroy()
      processing.destroy()
      if (mountFrame !== null) cancelAnimationFrame(mountFrame)
      if (positionFrame !== null) cancelAnimationFrame(positionFrame)
      document.removeEventListener('keydown', onKeyDown)
      document.removeEventListener('click', onDocumentClick, true)
      content.removeEventListener('toggle', queuePosition, true)
      window.removeEventListener('resize', queuePosition)
      window.removeEventListener('scroll', queuePosition, true)
      if (debugWindow[DEBUG_GLOBAL] === debug) delete debugWindow[DEBUG_GLOBAL]
      restoreHiddenSources()
      trackerButton?.remove()
      content.replaceChildren()
      mount.destroy()
      removeStyles()
    }
  },
}
