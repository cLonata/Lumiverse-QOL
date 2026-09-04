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
    justify-content: center;
    min-width: 0;
    max-width: min(100%, 220px);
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

  .lqol-tracker-button-label {
    min-width: 0;
    overflow-wrap: anywhere;
    text-align: center;
  }

  .lqol-tracker-button--processing::before {
    content: '';
    flex: 0 0 auto;
    width: 8px;
    height: 8px;
    margin-right: 6px;
    border-radius: 50%;
    background: var(--lumiverse-primary, var(--lumiverse-accent, currentColor));
    box-shadow: 0 0 8px color-mix(in srgb, var(--lumiverse-primary, var(--lumiverse-accent, currentColor)) 55%, transparent);
    animation: lqol-tracker-heartbeat 1.2s ease-in-out infinite;
  }

  @keyframes lqol-tracker-heartbeat {
    0%, 100% { opacity: .65; transform: scale(.86); }
    45% { opacity: 1; transform: scale(1.15); }
    70% { opacity: .78; transform: scale(.96); }
  }

  @media (prefers-reduced-motion: reduce) {
    .lqol-tracker-button--processing::before { animation: none; }
  }

  .sst-tracker-generating,
  .spindle-message-tag-pending[data-spindle-extension-id="silly_sim_tracker"] {
    display: none !important;
  }

  .lqol-simtracker-pending {
    display: none !important;
  }

  /* Hide only inline cLonata sources. sanitizeClone marks a cloned host so
     the tracker rendered in the QOL popup remains visible. */
  .sst-message-tracker-host:has([data-clonata-qol-tracker="true"]):not([data-lqol-tracker-mirror="true"]) {
    display: none !important;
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

  /* The preset's location field is a scene summary. Its source CSS was
     single-line/ellipsis, so scope normal wrapping to the popup mirror. */
  .lqol-tracker-content .clonata-qol-location {
    overflow: visible;
    text-overflow: clip;
    white-space: normal;
    overflow-wrap: anywhere;
  }

  .lqol-tracker-content .clonata-qol-meters {
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 4px;
  }

  .lqol-tracker-content .clonata-qol-meter {
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
  }

  .lqol-tracker-content .clonata-qol-meter-icon {
    width: 15px;
    height: 15px;
    margin-bottom: 3px;
    color: var(--lumiverse-text-muted, var(--lumiverse-text-dim));
  }

  .lqol-tracker-content .clonata-qol-meter-label {
    overflow-wrap: anywhere;
    font-size: 10px;
    line-height: 1.15;
  }

  @media (max-width: 380px) {
    .lqol-tracker-content .clonata-qol-meters {
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 6px;
    }
  }

  @media (max-width: 600px) {
    .lqol-tracker-button {
      padding: 0 8px;
    }
  }
`
