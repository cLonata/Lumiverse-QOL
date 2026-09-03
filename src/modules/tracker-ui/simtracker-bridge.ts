export interface SimTrackerSnapshot {
  available: boolean
  root: HTMLElement | null
  host: HTMLElement | null
  characterName: string | null
  isClonataQolPreset: boolean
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

const TRACKER_SELECTOR = '.sst-message-tracker-host, .sst-side-tracker-root > #silly-sim-tracker-container, #silly-sim-tracker-container, .clonata-qol-tracker, .nw-tracker'

const cleanCharacterName = (value: string | null | undefined): string | null => {
  const name = value?.replace(/\s+/g, ' ').trim()
  if (!name || name.length > 80 || rejectedNames.has(name.toLowerCase())) return null
  return name
}

const isVisible = (element: HTMLElement): boolean => {
  // QOL-hidden cLonata sources remain authoritative tracker DOM. Keep them
  // observable so the stylesheet's immediate source suppression cannot block
  // cloning newly generated cards.
  if (
    element.classList.contains('lqol-tracker-source-hidden') ||
    (element.matches('.sst-message-tracker-host') && !!element.querySelector('[data-clonata-qol-tracker="true"]'))
  ) return true
  return element.isConnected &&
    !element.hidden &&
    element.getAttribute('aria-hidden') !== 'true' &&
    !element.closest('[hidden], [aria-hidden="true"]')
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

const getClonataQolCharacterName = (root: HTMLElement): string | null => {
  const presetRoot = root.matches('[data-clonata-qol-tracker="true"]')
    ? root
    : root.querySelector<HTMLElement>('[data-clonata-qol-tracker="true"]')
  if (!presetRoot) return null

  const characters = Array.from(presetRoot.querySelectorAll<HTMLElement>('[data-clonata-character="true"]'))
  const activeCharacters = characters.filter(
    (character) => character.getAttribute('data-clonata-character-active') === 'true',
  )

  for (const character of activeCharacters) {
    const name = cleanCharacterName(character.getAttribute('data-clonata-character-name'))
    if (name) return name
  }

  for (const character of characters) {
    const name = cleanCharacterName(character.getAttribute('data-clonata-character-name'))
    if (name) return name
  }

  for (const character of [...activeCharacters, ...characters]) {
    // The preset contract is authoritative. If its name attribute is absent,
    // only inspect the heading belonging to that same character card.
    const headingName = cleanCharacterName(character.querySelector<HTMLElement>('.clonata-qol-name')?.textContent)
    if (headingName) return headingName
  }

  return null
}

const getHeadingCharacterName = (root: HTMLElement): string | null => {
  const characterSections = root.querySelectorAll<HTMLElement>(
    '.sim-tracker-card[data-character], [data-character-name], [data-sst-character-name]',
  )
  for (const section of characterSections) {
    const heading = section.querySelector<HTMLElement>('h1, h2, h3, h4, h5, h6, [role="heading"]')
    const name = cleanCharacterName(heading?.textContent)
    if (name) return name
  }
  return null
}

const resolveCharacterName = (root: HTMLElement): string | null =>
  getClonataQolCharacterName(root) ?? getStructuredCharacterName(root) ?? getHeadingCharacterName(root)

const findLatestTracker = (): HTMLElement | null => {
  // Current SimTracker wraps inline cards in this host. The remaining selectors
  // cover side-mounted cards and the imported Narrative Weave preset.
  const candidates = Array.from(
    document.querySelectorAll<HTMLElement>(
      TRACKER_SELECTOR,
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
  host: root?.matches('.sst-message-tracker-host')
    ? root
    : root?.closest<HTMLElement>('.sst-message-tracker-host') ?? null,
  characterName: root ? resolveCharacterName(root) : null,
  isClonataQolPreset: !!root &&
    (root.matches('[data-clonata-qol-tracker="true"]') || !!root.querySelector('[data-clonata-qol-tracker="true"]')),
  signature: root ? root.innerHTML : null,
})

const snapshotsMatch = (a: SimTrackerSnapshot, b: SimTrackerSnapshot): boolean =>
  a.root === b.root &&
  a.host === b.host &&
  a.characterName === b.characterName &&
  a.isClonataQolPreset === b.isClonataQolPreset &&
  a.signature === b.signature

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

  const isTrackerMutation = (node: Node): boolean => {
    if (!(node instanceof Element)) return false
    if (node.closest('.lqol-tracker-content')) return false
    return node.matches(TRACKER_SELECTOR) || !!node.querySelector(TRACKER_SELECTOR) || !!node.closest(TRACKER_SELECTOR)
  }

  const observer = new MutationObserver((mutations) => {
    if (mutations.some((mutation) =>
      mutation.type === 'attributes'
        ? isTrackerMutation(mutation.target)
        : isTrackerMutation(mutation.target) || Array.from(mutation.addedNodes).some(isTrackerMutation) || Array.from(mutation.removedNodes).some(isTrackerMutation),
    )) queueRefresh()
  })
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: [
      'hidden',
      'aria-hidden',
      'data-character',
      'data-character-name',
      'data-sst-character-name',
      'data-clonata-qol-tracker',
      'data-clonata-character',
      'data-clonata-character-name',
      'data-clonata-character-active',
      'data-clonata-qol-revision',
    ],
    childList: true,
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
