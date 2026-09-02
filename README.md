# Lumiverse QoL

A modular Lumiverse Spindle extension for quality-of-life features.

## Development

```sh
bun install
bun run typecheck
bun run build
```

The frontend entry point initializes the modules registered in `src/modules/` and
disposes them in reverse order when Lumiverse unloads the extension.

## Modules

### Tracker UI

Adds a quick-toolbar button that mirrors the newest rendered Silly Sim Tracker
card for the active chat. The bridge is read-only and leaves the inline card in
place.

v0.1.4 provides an owned `cLonata QOL` preset. Its install button downloads
the preset and opens SimTracker's native import control; SimTracker then
assigns its own ID, selects it, and persists the selection.
