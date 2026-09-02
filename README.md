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

Adds a quick-toolbar button that toggles an empty Tracker popup. Tracker data
integration is not connected yet.
