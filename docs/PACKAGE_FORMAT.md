# Companion Package Format

A Companion is a folder. This document defines every file in it. JSON Schemas for these files live in [`companion-sdk/schema/`](../companion-sdk/schema/).

```
my-companion/
  manifest.json
  layout.json
  logic.ts
  permissions.json
  capabilities.json
  triggers.json
  settings.schema.json
  assets/
  CHANGELOG.md
```

## `manifest.json`

```json
{
  "id": "com.example.media-remote",
  "name": "Media Remote",
  "version": "1.2.0",
  "sdkVersion": "1.0.0",
  "requiresRuntime": ">=1.2.0",
  "author": "Example Author",
  "license": "MIT",
  "description": "Playback controls for whatever's playing on desktop.",
  "categories": ["media"],
  "checksum": "sha256-9f2c...",
  "signature": "base64-ed25519-signature...",
  "publisherIdentity": "example-author.sidekick-publisher",
  "verificationStatus": "unsigned"
}
```

| Field | Notes |
|---|---|
| `sdkVersion` | The Companion SDK surface (Intents, Components, hooks) it was written against. |
| `requiresRuntime` | Semver range for the **desktop runtime** itself — kept separate from `sdkVersion` so the runtime can add new capabilities without forcing every installed Companion to bump. See [ARCHITECTURE.md §9](ARCHITECTURE.md#9-package-format-signing-and-runtime-compatibility). |
| `checksum` | SHA-256 over the packed Companion contents. |
| `signature` | Signature over `checksum`, produced by the publisher's key at pack/publish time. |
| `publisherIdentity` | Publisher identifier the signature verifies against. Absent/unresolvable → `verificationStatus: "unsigned"`. |
| `verificationStatus` | One of `"unsigned"`, `"signed"`, `"verified-publisher"` (the last is a Marketplace-side program, not a cryptographic difference — see roadmap). |

Unsigned packages (`verificationStatus: "unsigned"`) always show an install-time warning. This is not a install-time gate, since local/dev/sideloaded Companions are always allowed — it's a disclosure, not a restriction.

## `capabilities.json`

Declares what the Companion needs from the environment, distinct from what it's *permitted* to do (that's `permissions.json`). See [ARCHITECTURE.md §6](ARCHITECTURE.md#6-capability-system-vs-permission-system).

```json
{
  "required": [
    { "type": "desktop", "id": "obs" }
  ],
  "optional": [
    { "type": "mobile", "id": "flashlight" },
    { "type": "mobile", "id": "haptics" }
  ]
}
```

- `required` capabilities are checked before install/activation is even offered — a Companion requiring `obs` simply won't offer to activate on a machine where the OBS detector plugin reports absent.
- `optional` capabilities degrade gracefully: the SDK exposes an `isAvailable(capabilityId)` check so layout/logic can conditionally render (e.g., hide a flash-toggle button when `flashlight` isn't present) instead of failing.

Known desktop capability ids (extensible via detector plugins): `obs`, `spotify`, `vscode`, `unity`, `discord`, `chrome`. Known mobile capability ids: `camera`, `nfc`, `flashlight`, `biometrics`, `gps`, `gyroscope`, `accelerometer`.

## `permissions.json`

```json
{
  "permissions": [
    { "id": "media.control", "justification": "Play/pause/skip the active media session." },
    { "id": "clipboard.read", "justification": "Paste the current track name into chat." }
  ]
}
```

Every permission id maps 1:1 to an Intent family in [SDK_SPEC.md](SDK_SPEC.md#intent-catalog). Users approve permissions individually at Enable time (§11 Lifecycle) and can revoke at runtime.

## `triggers.json`

Expanded trigger system — see [ARCHITECTURE.md §7](ARCHITECTURE.md#7-trigger-system-app-detection) for the per-OS feasibility notes, especially the browser-bridge dependency for `url` triggers.

```json
{
  "triggers": [
    { "type": "process", "match": "obs64.exe" },
    { "type": "processName", "match": "OBS", "platform": "darwin" },
    { "type": "windowTitle", "match": "OBS *", "mode": "glob" },
    { "type": "windowClass", "match": "obs-Main" },
    { "type": "url", "match": "*.youtube.com/*", "requiresBridge": "browser-extension" },
    { "type": "mimeType", "match": "audio/*" },
    { "type": "fileExtension", "match": ".blend" },
    { "type": "protocolHandler", "match": "spotify:" },
    { "type": "manual" }
  ]
}
```

Trigger `type` values: `process`, `windowTitle`, `windowClass`, `url`, `mimeType`, `fileExtension`, `protocolHandler`, `manual`, or a custom id registered by a **detector plugin** (third-party AppDetector extension, SDK Maturity phase). A Companion may declare several; the first to match activates it. `manual` always applies regardless of platform and is the guaranteed fallback (notably on Wayland, where window introspection is restricted).

## `layout.json`

Declarative UI tree compiled by the Renderer into a [Virtual Companion Tree](ARCHITECTURE.md#13-virtual-companion-tree-vct), then into React Native Component Registry elements. Node shape:

```json
{
  "type": "Card",
  "props": { "title": "Now Playing" },
  "children": [
    { "type": "Label", "props": { "bind": "state.trackName" } },
    { "type": "Button", "props": { "label": "Play/Pause", "onPress": { "intent": "media.playPause" } } }
  ]
}
```

`props.bind` reads from synced State Engine state; `onPress.intent` emits an Intent by name (never a direct OS call — see [ARCHITECTURE.md §10](ARCHITECTURE.md#10-ipc-layer)). `onPress`/`onChange` may also carry a literal or templated `value` (e.g. `"value": "{item.name}"` inside a `List`'s child template — see below) that gets sent alongside the intent.

A `List` node's `props.bind` must resolve to an array; its single child is treated as a template repeated once per array element, with whole-string `"{item.someField}"` placeholders in that template substituted with the matching field from each element (partial-string interpolation isn't supported yet — see `docs/ARCHITECTURE.md` §18.5). `example-companions/obs-stream-deck/layout.json` uses this to render one Button per OBS scene.

## `logic.ts`

Optional power-user script, compiled to a sandboxed bundle at pack time. Written against `companion-sdk/runtime-types` — Intents via `request(name, params)`, Lifecycle hooks (`onActivate`, `onSuspend`, …), and `state.get`/`state.set`. Never has ambient filesystem, process, or network access — see [ARCHITECTURE.md §4](ARCHITECTURE.md#4-security-model).

## `settings.schema.json`

Creator-exposed, user-configurable settings (e.g., "OBS Scene Name", "Spotify Device"), rendered as a form by the runtime. Configured once, read by `logic.ts`/`layout.json` bindings automatically.

```json
{
  "fields": [
    { "id": "sceneName", "label": "OBS Scene Name", "type": "string", "default": "Main" }
  ]
}
```

## `assets/`

Icons and images referenced by `layout.json`.

## `CHANGELOG.md`

Free-form release notes, surfaced by the Marketplace on update.

## Companion Bundle (export format)

The artifact a creator actually produces to share a Companion, and what a user downloads to import one — the "export/upload/download/import" loop from the platform vision. No real archive format (zip/tar) or Marketplace packaging exists yet, so `companion-sdk/cli`'s `pack`/`unpack` commands use a single dependency-free JSON file as the MVP stand-in:

```json
{
  "format": "sidekick-companion-bundle@1",
  "packedAt": "2026-07-06T12:00:00.000Z",
  "files": {
    "manifest.json": "{ ...raw file text... }",
    "layout.json": "{ ...raw file text... }",
    "capabilities.json": "...",
    "permissions.json": "...",
    "triggers.json": "...",
    "settings.schema.json": "...",
    "logic.ts": "...",
    "CHANGELOG.md": "...",
    "assets/icon.png": "base64:iVBORw0KG..."
  }
}
```

- `sidekick-cli pack <companionDir> [outFile]` — validates the folder against `companion-sdk/schema/*.json`, refuses to pack an invalid one, then writes every package text file inline and every `assets/*` file base64-encoded (prefixed `base64:`) into one `<id>-<version>.sidekick-companion.json` file.
- `sidekick-cli unpack <bundle> [outDir]` — reverses it: recreates the folder structure and re-validates the result.

This bundle is not yet wired into the running desktop runtime automatically — `unpack` writes wherever you point it, and `desktop-runtime`'s Companion loader (`companion_host/loader.rs`) currently reads a fixed example-companions path (see `docs/ARCHITECTURE.md` §18.7). Connecting "unpack into the loader's directory" is the remaining step to a real end-to-end import flow. A real archive format and/or Marketplace-native packaging may replace this bundle format once the Marketplace exists.
