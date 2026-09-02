export const trackerUiStyles = `
  .lqol-tracker-overlay {
    position: fixed;
    inset: 0;
    z-index: 90;
    pointer-events: none;
  }

  .lqol-tracker-panel {
    position: fixed;
    max-height: 65vh;
    overflow: auto;
    box-sizing: border-box;
    padding: 12px;
    color: var(--lumiverse-text);
    background: var(--lumiverse-bg-elevated);
    border: 1px solid var(--lumiverse-border);
    border-radius: var(--lumiverse-radius);
    box-shadow: var(--lumiverse-shadow, 0 8px 24px rgb(0 0 0 / 14%));
    backdrop-filter: none;
    -webkit-backdrop-filter: none;
    pointer-events: auto;
  }

  [data-glass] .lqol-tracker-panel {
    background:
      radial-gradient(
        120% 85% at 50% -30%,
        color-mix(in srgb, var(--lumiverse-primary-020) 45%, transparent),
        transparent 58%
      ),
      linear-gradient(
        180deg,
        color-mix(in srgb, var(--lumiverse-text) 6%, transparent),
        transparent 70%
      ),
      linear-gradient(
        180deg,
        color-mix(in srgb, var(--lcs-glass-bg) 78%, var(--lumiverse-bg-elevated) 22%),
        color-mix(in srgb, var(--lcs-glass-bg) 70%, var(--lumiverse-bg) 30%)
      );
    border-color: var(--lcs-glass-border);
    backdrop-filter: blur(var(--lcs-glass-blur));
    -webkit-backdrop-filter: blur(var(--lcs-glass-blur));
  }

  .lqol-tracker-button {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-height: 32px;
    padding: 0 10px;
    color: var(--lumiverse-text);
    font: inherit;
    font-size: 13px;
    line-height: 1;
    background: var(--lumiverse-fill-subtle);
    border: 1px solid var(--lumiverse-border);
    border-radius: var(--lumiverse-radius);
    cursor: pointer;
  }

  .lqol-tracker-button:hover,
  .lqol-tracker-button--active {
    background: var(--lumiverse-fill, var(--lumiverse-fill-subtle));
  }

  .lqol-tracker-button:active {
    transform: translateY(1px);
  }

  .lqol-tracker-button-icon {
    color: var(--lumiverse-text-dim);
    font-size: 16px;
    line-height: 1;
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

  .lqol-tracker-content {
    width: 100%;
    max-width: 100%;
    overflow-x: hidden;
    box-sizing: border-box;
  }

  .lqol-tracker-content > * {
    max-width: 100%;
    box-sizing: border-box;
  }

  .lqol-tracker-source-hidden {
    display: none !important;
  }

  .lqol-tracker-content .clonata-qol-tracker {
    width: 100%;
    max-width: 100%;
  }

  @media (max-width: 600px) {
    .lqol-tracker-button {
      padding: 0 8px;
    }
  }
`
