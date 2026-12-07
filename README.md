# Lumiverse QoL

A modular Lumiverse Spindle extension for quality-of-life features.

## Development

```sh
bun install
bun run typecheck
bun run build
bun test
```

The frontend entry point initializes the modules registered in `src/modules/` and
disposes them in reverse order when Lumiverse unloads the extension.

## Modules

### Loom Preset Sync (v0.3.1)

Install Fleuriste's native Loom preset first, retaining its `Fleuriste` name and
`metadata.source.type = fleuriste`. Grant **presets** and **cors_proxy** in the
extension's permissions; the existing **app_manipulation** permission remains.
Some accounts require an administrator to grant `cors_proxy`.

Open the native **Loom Preset Sync** drawer tab, select **Fleuriste** and **Main**
or **Staging**, then press **Force Update**. Save/close the Loom editor first.
The button is disabled during synchronization; status shows errors or the last
verified branch, full source commit and UTC timestamp. Reopen Loom afterward to
refresh an already-open editor. This is manual synchronization, with no polling
of GitHub or semantic-version gate.

Only `cLonata/Lumiverse-Fleuriste` and branches `main`/`staging` are allowlisted.
Fleuriste publishes compiled native schema-v1 artifacts at:

- [Main Loom artifact](https://raw.githubusercontent.com/cLonata/Lumiverse-Fleuriste/main/dist/Fleuriste.loom.json)
- [Staging Loom artifact](https://raw.githubusercontent.com/cLonata/Lumiverse-Fleuriste/staging/dist/Fleuriste.loom.json)

The documented companion path is `dist/Fleuriste.regex.json`; regex is **not**
synchronized. Its compiler exports global scripts without safe preset ownership
and reconciliation, so no regex APIs or permissions are used.

**Compatibility (v0.3.1):** newer Lumiverse builds reject frontend bundles that call
`crypto.randomUUID` directly, which broke loading over HTTP/LAN. Loom Sync now uses
the host's `ctx.uuid.v4()` for its request-correlation session id, falling back to
`crypto.getRandomValues` on hosts without `frontend-uuid-v1`. Development types are
pinned to `lumiverse-spindle-types@0.6.84`, matching the host.

Downloads use public GitHub endpoints without credentials: resolve
`https://api.github.com/repos/cLonata/Lumiverse-Fleuriste/commits/{branch}`, then
fetch the artifact using the returned immutable commit SHA. Cache-busting query
parameters and no-cache headers bypass stale branch content. Downloads have a
30-second deadline per request and a 4 MiB JSON limit, in addition to host limits.
Malformed, incompatible or missing artifacts never reach a preset write.

#### Update and preservation rules

An initial match requires exactly one Loom preset with the expected name and
source metadata. Missing or ambiguous installations fail without mutation.
An extension/user-scoped binding then pins that local ID across repeated updates
and branch switches. A missing/renamed bound preset fails without automatic
rebinding. Sync never creates, deletes, duplicates or renames a preset.

| Source-managed (replaced) | User-managed (preserved) |
| --- | --- |
| Block definitions and order, with source block IDs | Installed ID/name/provider/engine and ownership |
| Description, cover, source provenance, schema and source version | Generation parameters, custom body and all `prompts` settings |
| Variable definitions and defaults | Model/profile bindings, default status and unrelated metadata |
| Removed blocks and orphan variable values are pruned | Compatible enabled selections and variable values matched by stable block/variable ID |

Changed marker/group/category semantics reset that block's selection to the
source default. Radio groups retain at most one enabled child. Renamed variables
retain values when their stable ID/type and value constraints remain compatible;
incompatible values use the new default. External preset-profile rows are not
modified; their selections still apply to surviving stable block IDs. Custom
block edits/additions are source-managed and will be replaced/removed.

#### Backups and recovery

Before writing, sync reads the latest preset/revision, saves and reads back a
complete snapshot in `loom-sync/fleuriste-backup.json` using `spindle.userStorage`
with the authenticated user ID. Exactly one snapshot is retained per user/source.
**Download backup** exports this recovery envelope, including its `preset` field.
Binding and last-success records use sibling `fleuriste-binding.json` and
`fleuriste-success.json` paths. These are extension/user storage, never global storage.

Writes include `expected_cache_revision`. Conflicts are reported without retry.
Only a successful readback of the source and preserved fields records success.
Failed or uncertain writes leave the snapshot marked `prepared`; further updates
are blocked, including after a backend restart, so recovery evidence is retained.
Storage failures also abort; unreadable records are not treated as missing.

Recovery is manual: download the snapshot and have a trusted extension/operator
use supported `spindle.presets.get(id, userId)` and `update(id, input, userId)` to
restore its `parameters`, `prompts`, `prompt_order` and `metadata` to the **same**
ID with the **current** revision precondition. Review intervening edits first;
never replay the backup's stale revision. Read back and verify the restored data,
then mark that user's backup `phase: verified` through `userStorage.setJson` to
unblock sync. Do not import it as a new preset or edit the database. No automatic
rollback can overwrite concurrent user edits. Recovery requires a trusted host
integration; this release provides a backup download, not a restore button.

#### Compatibility and validation

The narrow compatibility types in `loom-sync/types.ts` match inspected Lumiverse
commit `128555fb`: paginated `presets.list({limit, offset, userId})`,
`get(id, userId)`, `update(id, {expected_cache_revision, ...}, userId)`, and
`cors(url, options)` returning `{status, headers, body}`. Installed Spindle types
0.1.9 omit the preset and targeted-reply additions; no dependency was upgraded.
Missing capabilities/permissions fail within this module.

Messages use `onFrontendMessage`'s authenticated user/session and targeted
`sendToFrontend` replies, with request correlation. Preset writes emit native
`PRESET_CHANGED`; Lumiverse refreshes its registry. Open editor drafts are not
overwritten. In-flight writes retain their lock until the host responds.

Module files separate UI/styles, source registry, retrieval, native validation,
preset reconciliation, scoped storage and backend transaction handling. The
backend entry only registers Loom Sync alongside existing provisioning.

Tests mock Spindle/HTTP/storage and exercise identity, branches, same-version
updates, preservation, concurrency, revisions, failures, UI lifecycle and release
metadata. Typecheck/build and read-only validation of Fleuriste's local compiler
output do not establish live browser layout or live Lumiverse behavior. A live
smoke test against a running Lumiverse remains necessary.

Release notes: [CHANGELOG.md](CHANGELOG.md).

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
