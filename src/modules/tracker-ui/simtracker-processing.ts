export type SimTrackerProcessingSource =
  | 'simtracker-generating'
  | 'spindle-pending'
  | 'both'
  | null

export interface SimTrackerProcessingState {
  active: boolean
  source: SimTrackerProcessingSource
}

export interface SimTrackerProcessingObserver {
  getState(): SimTrackerProcessingState
  subscribe(listener: (state: SimTrackerProcessingState) => void): () => void
  destroy(): void
}

const GENERATING_SELECTOR = '.sst-tracker-generating'
const SPINDLE_PENDING_SELECTOR = '.spindle-message-tag-pending[data-spindle-extension-id="silly_sim_tracker"]'
const COMPLETION_GRACE_MS = 300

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

const getState = (): SimTrackerProcessingState => {
  const hasGenerating = Array.from(document.querySelectorAll<HTMLElement>(GENERATING_SELECTOR)).some(isCurrentIndicator)
  const hasSpindlePending = Array.from(document.querySelectorAll<HTMLElement>(SPINDLE_PENDING_SELECTOR)).some(isCurrentIndicator)
  const source: SimTrackerProcessingSource = hasGenerating && hasSpindlePending
    ? 'both'
    : hasGenerating
      ? 'simtracker-generating'
      : hasSpindlePending
        ? 'spindle-pending'
        : null
  return { active: source !== null, source }
}

const statesMatch = (a: SimTrackerProcessingState, b: SimTrackerProcessingState): boolean =>
  a.active === b.active && a.source === b.source

export const createSimTrackerProcessingObserver = (): SimTrackerProcessingObserver => {
  const listeners = new Set<(state: SimTrackerProcessingState) => void>()
  let state = getState()
  let completionTimer: number | null = null

  const emit = (next: SimTrackerProcessingState) => {
    if (statesMatch(state, next)) return
    state = next
    listeners.forEach((listener) => listener(state))
  }

  const refresh = () => {
    const next = getState()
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
      if (!getState().active) emit({ active: false, source: null })
    }, COMPLETION_GRACE_MS)
  }

  const observer = new MutationObserver(refresh)
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['class', 'style', 'hidden', 'aria-hidden'],
    childList: true,
    subtree: true,
  })

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    destroy() {
      observer.disconnect()
      if (completionTimer !== null) window.clearTimeout(completionTimer)
      listeners.clear()
    },
  }
}
