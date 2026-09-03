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
  matchedByFallback: number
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
const COMPLETION_GRACE_MS = 300

type PendingMatch = 'attribute' | 'fallback' | null

const normalizedText = (element: HTMLElement): string =>
  (element.innerText || element.textContent || '').replace(/\s+/g, ' ').trim().toLowerCase()

const classifySimTrackerPending = (element: HTMLElement): PendingMatch => {
  const extensionId = element.getAttribute('data-spindle-extension-id')
  if (extensionId !== null) return extensionId === SIMTRACKER_EXTENSION_ID ? 'attribute' : null

  const text = normalizedText(element)
  return text.includes('silly sim tracker') && text.includes('processing this part of the message')
    ? 'fallback'
    : null
}

const isCurrentIndicator = (element: HTMLElement): boolean => {
  if (!element.isConnected || element.hidden || element.getAttribute('aria-hidden') === 'true') return false

  // QOL presentation-hides the indicator itself. Inspect its containing
  // surfaces instead so style ownership does not mask active work.
  for (let parent = element.parentElement; parent; parent = parent.parentElement) {
    if (parent.hidden || parent.getAttribute('aria-hidden') === 'true') return false
    const style = window.getComputedStyle(parent)
    if (style.display === 'none' || style.visibility === 'hidden') return false
  }
  return true
}

const statesMatch = (a: SimTrackerProcessingState, b: SimTrackerProcessingState): boolean =>
  a.active === b.active && a.source === b.source

export const createSimTrackerProcessingObserver = (): SimTrackerProcessingObserver => {
  const listeners = new Set<(state: SimTrackerProcessingState) => void>()
  const markedPendingNodes = new Set<HTMLElement>()
  let completionTimer: number | null = null
  let diagnostics: SimTrackerProcessingDiagnostics

  const evaluate = (): SimTrackerProcessingDiagnostics => {
    const pendingCandidates = Array.from(document.querySelectorAll<HTMLElement>(PENDING_SELECTOR))
    let matchedByAttribute = 0
    let matchedByFallback = 0
    const matchedPending = pendingCandidates.filter((element) => {
      const match = classifySimTrackerPending(element)
      if (match === 'attribute') matchedByAttribute += 1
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
      matchedByFallback,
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

  const observer = new MutationObserver(refresh)
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['class', 'style', 'hidden', 'aria-hidden', 'data-spindle-extension-id'],
    childList: true,
    characterData: true,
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
      if (completionTimer !== null) window.clearTimeout(completionTimer)
      markedPendingNodes.forEach((element) => element.classList.remove('lqol-simtracker-pending'))
      markedPendingNodes.clear()
      listeners.clear()
    },
  }
}
