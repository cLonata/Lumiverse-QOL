export const trackerUiStyles = `
  .lqol-tracker-overlay {
    position: fixed;
    inset: 0;
    z-index: 90;
  }

  .lqol-tracker-panel {
    position: fixed;
    right: 20px;
    bottom: 80px;
    width: min(440px, calc(100vw - 32px));
    max-height: 65vh;
    overflow: auto;
    box-sizing: border-box;
    padding: 18px;
    color: var(--lumiverse-text);
    background: var(--lumiverse-fill-subtle);
    border: 1px solid var(--lumiverse-border);
    border-radius: var(--lumiverse-radius);
    box-shadow: 0 12px 32px rgb(0 0 0 / 18%);
    backdrop-filter: blur(16px);
  }

  .lqol-tracker-title {
    margin: 0;
    font-size: 16px;
  }

  .lqol-tracker-message {
    margin: 8px 0 0;
    color: var(--lumiverse-text-dim);
    font-size: 13px;
  }

  @media (max-width: 600px) {
    .lqol-tracker-panel {
      right: 16px;
      bottom: 72px;
      width: calc(100vw - 32px);
    }
  }
`
