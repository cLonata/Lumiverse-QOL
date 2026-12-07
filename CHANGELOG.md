# Changelog

### v0.3.1 — Lumiverse frontend capability compatibility

**Fixed**

- Extension failed to load on newer Lumiverse with "blocked frontend capabilities:
  direct crypto.randomUUID API usage". Loom Sync's request session id now uses
  `ctx.uuid.v4()` (fallback: `crypto.getRandomValues` when the host lacks `ctx.uuid`).
- Updated `lumiverse-spindle-types` dev dependency to 0.6.84 so `ctx.uuid` is typed.
- Added regression tests, including a scan of the built bundle for `randomUUID`.

Request correlation, concurrency protection, revision checks, backups, identity
binding, readback verification, tracker modules and bundled SimTracker revision 4
are unchanged.

### v0.3.0 â€” Loom Preset Sync

**Added**

- Independent Loom Preset Sync module in a native drawer tab.
- Fleuriste source with Main/Staging selection and manual Force Update.
- In-place updates with stable preset/block IDs, native artifact validation,
  a recoverable user-scoped backup and download control.
- Compact operation errors and last successful branch, commit and timestamp.

**Improved**

- Independent QoL utilities remain separated by module.
- Persistent source identity binding, revision-checked writes, readback verification
  and per-user concurrency protection.

**Compatibility**

- Tracker UI, SimTracker provisioning and bundled tracker revision 4 are unchanged.
- Loom synchronization requires `presets` and `cors_proxy` permissions in addition
  to existing `app_manipulation`, and revision-aware Spindle preset APIs.

**Known limitations**

- Requires an existing native Fleuriste installation and a compiled artifact
  published on the selected branch.
- Regex synchronization is excluded; the independent export uses global scope
  without a safe preset-owned reconciliation contract.
- Save/close Loom before updating and reopen it afterward. Native change events
  refresh the registry, not an already-open editor's unsaved draft.
- Uncertain writes or failed verification retain the backup and block further
  synchronization pending manual recovery review. No blind retries or rollback.
- Validation is local and mocked; no live Lumiverse deployment was performed.
