export interface SimTrackerSnapshot {
  available: boolean
  root: HTMLElement | null
  characterName: string | null
  signature: string | null
}

export interface SimTrackerBridge {
  getSnapshot(): SimTrackerSnapshot
  subscribe(listener: (snapshot: SimTrackerSnapshot) => void): () => void
  destroy(): void
}

const rejectedNames = new Set([
  'tracker',
  'world',
  'timeline',
  'scene',
  'narrative weave',
  'plot momentum',
  'scene continuity',
  'characters',
  'relationship',
  'relationships',
  'stats',
  'details',
])

const cleanCharacterName = (value: string | null | undefined): string | null => {
  const name = value?.replace(/\s+/g, ' ').trim()
  if (!name || name.length > 80 || rejectedNames.has(name.toLowerCase())) return null
  return name
}

const isVisible = (element: HTMLElement): boolean => {
  if (element.hidden || element.getAttribute('aria-hidden') === 'true') return false
  const style = window.getComputedStyle(element)
  return style.display !== 'none' && style.visibility !== 'hidden' && element.getClientRects().length > 0
}

const getStructuredCharacterName = (root: HTMLElement): string | null => {
  const character = root.querySelector<HTMLElement>('.sim-tracker-card[data-character]')
  const nodes = [character, root].filter((node): node is HTMLElement => !!node)
  const attributes = ['data-character', 'data-character-name', 'data-sst-character-name']

  for (const node of nodes) {
    for (const attribute of attributes) {
      const name = cleanCharacterName(node.getAttribute(attribute))
      if (name) return name
    }
  }

  return null
}

const getHeadingCharacterName = (root: HTMLElement): string | null => {
  const headings = root.querySelectorAll<HTMLElement>('h1, h2, h3, h4, h5, h6, [role="heading"]')
  for (const heading of headings) {
    const name = cleanCharacterName(heading.innerText || heading.textContent)
    if (name) return name
  }
  return null
}

const resolveCharacterName = (root: HTMLElement): string | null =>
  getStructuredCharacterName(root) ?? getHeadingCharacterName(root)

const findLatestTracker = (): HTMLElement | null => {
  // Current SimTracker wraps inline cards in this host. The remaining selectors
  // cover side-mounted cards and the imported Narrative Weave preset.
  const candidates = Array.from(
    document.querySelectorAll<HTMLElement>(
      '.sst-message-tracker-host, .sst-side-tracker-root > #silly-sim-tracker-container, #silly-sim-tracker-container, .nw-tracker',
    ),
  ).filter(
    (element) =>
      element.isConnected &&
      !element.closest('.lqol-tracker-content') &&
      isVisible(element),
  )

  const roots = candidates.filter(
    (candidate) => !candidates.some((other) => other !== candidate && other.contains(candidate)),
  )
  return roots.at(-1) ?? null
}

const snapshotFor = (root: HTMLElement | null): SimTrackerSnapshot => ({
  available: root !== null,
  root,
  characterName: root ? resolveCharacterName(root) : null,
  signature: root ? root.innerHTML : null,
})

const snapshotsMatch = (a: SimTrackerSnapshot, b: SimTrackerSnapshot): boolean =>
  a.root === b.root && a.characterName === b.characterName && a.signature === b.signature

export const createSimTrackerBridge = (): SimTrackerBridge => {
  const listeners = new Set<(snapshot: SimTrackerSnapshot) => void>()
  let snapshot = snapshotFor(findLatestTracker())
  let frame: number | null = null

  const refresh = () => {
    frame = null
    const next = snapshotFor(findLatestTracker())
    if (snapshotsMatch(snapshot, next)) return
    snapshot = next
    listeners.forEach((listener) => listener(snapshot))
  }

  const queueRefresh = () => {
    if (frame !== null) return
    frame = requestAnimationFrame(refresh)
  }

  const observer = new MutationObserver(queueRefresh)
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['class', 'hidden', 'aria-hidden', 'data-character', 'data-character-name'],
    childList: true,
    characterData: true,
    subtree: true,
  })

  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    destroy() {
      observer.disconnect()
      if (frame !== null) cancelAnimationFrame(frame)
      listeners.clear()
    },
  }
}
