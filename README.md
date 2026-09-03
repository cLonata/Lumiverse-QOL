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

v0.1.9 provisions the owned `cLonata Lumiverse QOL` revision 4 preset when
the Silly Sim Tracker settings surface first mounts. Lumiverse QoL temporarily
intercepts only the hidden JSON picker created by Lumiverse's own
`ctx.uploads.pickFile()` call, supplies the bundled JSON as a `File`, and
clicks SimTracker's native **Import Preset** control. SimTracker parses,
persists, and selects the preset itself.

```
Silly Sim Tracker (upstream, untouched)
↑ native Import Preset path
↑ Lumiverse QoL provisioning bridge
↑ bundled cLonata Lumiverse QOL preset
```

Lumiverse-QOL does **not** modify the Silly Sim Tracker repository, installed
source files, or private storage. Current upstream SimTracker assigns a fresh
timestamped ID and appends every imported preset, so automatic upgrades are
intentionally user-triggered until it offers a native replacement API. There
is no supported API to delete stale imported SimTracker presets, so
Lumiverse-QOL does not use preset-deletion hacks. The fallback button downloads
the bundled JSON and opens SimTracker's normal picker.

For a transient source loss (for example, a frontend reload), the latest
completed cLonata tracker mirror is retained in memory and in `sessionStorage`.
The cache is keyed to the current chat, capped at 256 KB, and contains only the
already-sanitized mirror HTML. A live SimTracker source always wins; malformed
or unavailable cache data is ignored safely. Restored mirrors retain **Raw
Data** and **Copy** support. The cache lasts only for the browser session and
is never shared between chats.

The tracker’s collapsed **Raw Data** section shows the parsed tracker payload:
the complete `TrackerData` object SimTracker gives its Handlebars renderer as
`fallbackRaw` (`JSON.stringify(data, null, 2)`). It is not the literal,
pre-parse secondary-LLM response. The current payload can also be inspected
through `window.__LUMIVERSE_QOL_DEBUG__` with `getTrackerRaw()`,
`getTrackerParsed()`, and `getTrackerSnapshot()`.

Lumiverse-QOL has no supported public cross-extension interface for
SimTracker’s literal pre-parse `entry.payload`; it does not access SimTracker’s
private backend channel or storage.

If a generation reaches a tracker tag while SimTracker itself is reloading or
unavailable, Lumiverse may briefly show a literal partial `<tracker`. That is
an upstream interception gap; Lumiverse-QOL intentionally does not register a
second tracker-tag interceptor or alter message content.
