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
card for the active chat. Once the mirror is mounted, its matching inline host
is presentation-hidden without being removed or reparented.

v0.1.4 provides an owned `cLonata QOL` preset. Its install button downloads
the preset and opens SimTracker's native import control; SimTracker then
assigns its own ID, selects it, and persists the selection.

`cLonata QOL` only needs to be imported once through Silly Sim Tracker's
**Import Preset** control; SimTracker persists the imported preset. During
development, re-import the bundled revision when the preset changes (revision
2 does not replace revision 1 automatically).
