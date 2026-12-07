export const loomSyncStyles = `
  .lqol-loom-sync { padding: 16px; color: var(--lumiverse-text); font: inherit; }
  .lqol-loom-sync h3 { font-size: 1rem; margin: 0 0 12px; }
  .lqol-loom-sync-controls { display: flex; flex-wrap: wrap; gap: 10px; align-items: end; }
  .lqol-loom-sync label { display: grid; gap: 4px; flex: 1 1 110px; font-size: .85rem; }
  .lqol-loom-sync select, .lqol-loom-sync button {
    min-height: 40px; max-width: 100%; padding: 8px 10px; font: inherit;
    color: var(--lumiverse-text); background: var(--lumiverse-bg-elevated);
    border: 1px solid var(--lumiverse-border); border-radius: var(--lumiverse-radius, 8px);
  }
  .lqol-loom-sync button { cursor: pointer; }
  .lqol-loom-sync button:disabled { cursor: wait; opacity: .55; }
  .lqol-loom-sync :focus-visible { outline: 2px solid var(--lumiverse-primary, #9b87f5); outline-offset: 2px; }
  .lqol-loom-sync p { font-size: .85rem; line-height: 1.5; overflow-wrap: anywhere; }
  .lqol-loom-sync-last { opacity: .8; }
`
