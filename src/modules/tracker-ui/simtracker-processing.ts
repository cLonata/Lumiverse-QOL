export type SimTrackerProcessingSource =
  | 'simtracker-generating'
  | 'spindle-pending'
  | 'both'
  | null

export interface SimTrackerProcessingState {
  active: boolean
  source: SimTrackerProcessingSource
}

export interface SimTrackerProcessingDiagnostics extends SimTrackerProcessingState {
  pendingCandidates: number
  matchedPendingCount: number
  matchedByAttribute: number
  matchedByInstallationId: number
  matchedByManifestIdentifier: number
  matchedByFallback: number
  learnedSimTrackerInstallationId: string | null
}

export interface SimTrackerProcessingObserver {
  getState(): SimTrackerProcessingState
  getDiagnostics(): SimTrackerProcessingDiagnostics
  subscribe(listener: (state: SimTrackerProcessingState) => void): () => void
  destroy(): void
}

const GENERATING_SELECTOR = '.sst-tracker-generating'
const PENDING_SELECTOR = '.spindle-message-tag-pending'
const SIMTRACKER_EXTENSION_ID = 'silly_sim_tracker'
const SIMTRACKER_PENDING_TEXT = 'silly sim tracker is processing this part of the message...'
const COMPLETION_GRACE_MS = 300
const PROCESSING_SELECTOR = `${GENERATING_SELECTOR}, ${PENDING_SELECTOR}`

type PendingMatch = 'installation-id' | 'manifest-identifier' | 'fallback' | null

const normalizedText = (element: HTMLElement): string =>
  (element.textContent || '').replace(/\s+/g, ' ').trim().toLowerCase()

const isSimTrackerPendingText = (text: string): boolean => text === SIMTRACKER_PENDING_TEXT

const classifySimTrackerPending = (
  element: HTMLElement,
  learnedSimTrackerInstallationId: string | null,
  learnInstallationId: (installationId: string) => void,
): PendingMatch => {
  const extensionId = element.getAttribute('data-spindle-extension-id')
  if (extensionId && extensionId === learnedSimTrackerInstallationId) return 'installation-id'
  if (extensionId === SIMTRACKER_EXTENSION_ID) return 'manifest-identifier'

  const text = normalizedText(element)
  if (!isSimTrackerPendingText(text)) return null
  if (extensionId) learnInstallationId(extensionId)
  return 'fallback'
}

const isCurrentIndicator = (element: HTMLElement): boolean => {
  if (!element.isConnected || element.hidden || element.getAttribute('aria-hidden') === 'true') return false

  // QOL presentation-hides the indicator itself, so computed display state is
  // neither authoritative nor cheap here. Hidden DOM state is sufficient.
  return !element.closest('[hidden], [aria-hidden="true"]')
}

const statesMatch = (a: SimTrackerProcessingState, b: SimTrackerProcessingState): boolean =>
  a.active === b.active && a.source === b.source

export const createSimTrackerProcessingObserver = (): SimTrackerProcessingObserver => {
  const listeners = new Set<(state: SimTrackerProcessingState) => void>()
  const markedPendingNodes = new Set<HTMLElement>()
  let completionTimer: number | null = null
  let refreshFrame: number | null = null
  let learnedSimTrackerInstallationId: string | null = null
  let diagnostics: SimTrackerProcessingDiagnostics

  const evaluate = (): SimTrackerProcessingDiagnostics => {
    const pendingCandidates = Array.from(document.querySelectorAll<HTMLElement>(PENDING_SELECTOR))
    let matchedByAttribute = 0
    let matchedByInstallationId = 0
    let matchedByManifestIdentifier = 0
    let matchedByFallback = 0
    const matchedPending = pendingCandidates.filter((element) => {
      const match = classifySimTrackerPending(element, learnedSimTrackerInstallationId, (installationId) => {
        learnedSimTrackerInstallationId = installationId
      })
      if (match === 'installation-id') {
        matchedByAttribute += 1
        matchedByInstallationId += 1
      }
      if (match === 'manifest-identifier') {
        matchedByAttribute += 1
        matchedByManifestIdentifier += 1
      }
      if (match === 'fallback') matchedByFallback += 1
      if (match !== null) {
        element.classList.add('lqol-simtracker-pending')
        markedPendingNodes.add(element)
      }
      return match !== null
    })
    const hasGenerating = Array.from(document.querySelectorAll<HTMLElement>(GENERATING_SELECTOR)).some(isCurrentIndicator)
    const hasSpindlePending = matchedPending.some(isCurrentIndicator)
    const source: SimTrackerProcessingSource = hasGenerating && hasSpindlePending
      ? 'both'
      : hasGenerating
        ? 'simtracker-generating'
        : hasSpindlePending
          ? 'spindle-pending'
          : null
    return {
      active: source !== null,
      source,
      pendingCandidates: pendingCandidates.length,
      matchedPendingCount: matchedPending.length,
      matchedByAttribute,
      matchedByInstallationId,
      matchedByManifestIdentifier,
      matchedByFallback,
      learnedSimTrackerInstallationId,
    }
  }

  diagnostics = evaluate()
  let state: SimTrackerProcessingState = { active: diagnostics.active, source: diagnostics.source }

  const emit = (next: SimTrackerProcessingState) => {
    if (statesMatch(state, next)) return
    state = next
    listeners.forEach((listener) => listener(state))
  }

  const refresh = () => {
    diagnostics = evaluate()
    const next: SimTrackerProcessingState = { active: diagnostics.active, source: diagnostics.source }
    if (next.active) {
      if (completionTimer !== null) {
        window.clearTimeout(completionTimer)
        completionTimer = null
      }
      emit(next)
      return
    }
    if (!state.active || completionTimer !== null) return
    completionTimer = window.setTimeout(() => {
      completionTimer = null
      diagnostics = evaluate()
      if (!diagnostics.active) emit({ active: false, source: null })
    }, COMPLETION_GRACE_MS)
  }

  const queueRefresh = () => {
    if (refreshFrame !== null) return
    refreshFrame = requestAnimationFrame(() => {
      refreshFrame = null
      refresh()
    })
  }

  const isProcessingMutation = (node: Node): boolean =>
    node instanceof Element && (node.matches(PROCESSING_SELECTOR) || !!node.querySelector(PROCESSING_SELECTOR) || !!node.closest(PROCESSING_SELECTOR))

  const observer = new MutationObserver((mutations) => {
    if (mutations.some((mutation) =>
      mutation.type === 'attributes'
        ? isProcessingMutation(mutation.target)
        : isProcessingMutation(mutation.target) || Array.from(mutation.addedNodes).some(isProcessingMutation) || Array.from(mutation.removedNodes).some(isProcessingMutation),
    )) queueRefresh()
  })
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['hidden', 'aria-hidden', 'data-spindle-extension-id'],
    childList: true,
    subtree: true,
  })

  return {
    getState: () => state,
    getDiagnostics: () => diagnostics,
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    destroy() {
      observer.disconnect()
      if (refreshFrame !== null) cancelAnimationFrame(refreshFrame)
      if (completionTimer !== null) window.clearTimeout(completionTimer)
      markedPendingNodes.forEach((element) => element.classList.remove('lqol-simtracker-pending'))
      markedPendingNodes.clear()
      listeners.clear()
    },
  }
}
