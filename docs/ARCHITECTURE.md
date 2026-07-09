# Companion Platform — Architecture

## 1. Vision

Turn a smartphone into a dynamic, context-aware second screen for a desktop computer. When a user switches applications on their desktop, the phone should automatically become the best possible controller for that application — not a mirror of the desktop, but a purpose-built interface.

The platform framing is a pipeline, not just a runtime + store:

```
Desktop Runtime → Companion Runtime → Creator SDK → Creator Studio
    → Marketplace → Developer Portal → Package Registry → CI/CD → Analytics
```

The first six stages (Desktop Runtime through Marketplace) are covered by this document set and the MVP/Beta/Public roadmap phases. Developer Portal, standalone Package Registry, CI/CD, and Analytics are long-horizon services layered on top once there's a marketplace to serve — they're described in [ROADMAP.md](ROADMAP.md) but have no implementation surface yet.

## 2. Core Principles

- **Local-first**: pairing, sync, and Companion execution work entirely over the LAN. No account, no cloud dependency for the runtime to function.
- **Low latency**: UI updates land in under 30ms on a local network.
- **Cross-platform**: Windows, macOS, Linux desktop; Android and (future) iOS mobile.
- **Secure by construction**: encrypted transport after pairing, permission-gated APIs, sandboxed Companion code, signed packages.
- **Plugin-based**: Companions, AppDetectors, Transports, and Trigger types are all extension points, not hardcoded lists.

## 3. Layered Architecture

```
Companion Package
    │  install / validate / verify signature
    ▼
Companion Runtime (Host)
    │  IPC boundary
    ▼
  Plugins (sandboxed Companion logic instances)
    │  emit Intents — never call OS APIs directly
    ▼
  Capability Check → Permission Broker → Intent Translator → OS APIs
    │
    ▼
  State Engine (desktop side — authoritative)
    │  storage · subscriptions · patch generation · rollback · replay · versioning · history
    ▼
  Transport Layer (pluggable: WebSocket v1 / USB / Bluetooth / WebRTC / Enterprise Relay)
    │
    ▼
  State Engine (mobile side — client: apply patches, short resync history)
    │
    ▼
  Virtual Companion Tree (structural, renderer-agnostic)
    │
    ▼
  Renderer
    │
    ▼
  React Native Components (Component Registry)
```

**Layering rule:** every subsystem only talks to the layer directly below it through a narrow, typed interface. This is what lets any single layer evolve (new Transport, new renderer target, new OS) without the others knowing it happened.

- Everything **above the Transport Layer** is transport-agnostic — the State Engine, IPC, Permission Broker, and Companion Host never know or care whether bytes are moving over WebSocket, USB, or Bluetooth.
- Everything **above the Renderer** is renderer-agnostic — Companion authors and the State Engine only ever see the Virtual Companion Tree, never React Native primitives directly.

### 3.1 Desktop Runtime

Responsible for:
- Detecting the active application (`app_detector/`, per-OS, see §7)
- Hosting the Companion Runtime: loading, sandboxing, and lifecycle-managing installed Companions
- Enforcing Capabilities and Permissions on every Intent
- Owning the authoritative State Engine (state storage, patch generation, history)
- Running the Transport Layer's server side (WebSocket v1)
- Discovering and pairing phones
- Loading plugins (AppDetectors, Transports, Trigger types) beyond the built-in set

### 3.2 Mobile Runtime

Responsible for:
- Transport client + reconnect/resync
- Client-side State Engine (patch application, short local history for offline resync)
- Building the Virtual Companion Tree from synced state and rendering it via the Component Registry
- Local device concerns: pairing UI, theme, haptics, offline cache, camera/sensor bridges surfaced back to the desktop as Mobile Capabilities

### 3.3 Companion Marketplace

A discovery/publish service the runtime talks to only when the user chooses to browse or install something — **never required for a paired Companion to keep working.** This is the local-first boundary: the runtime operates fully offline; the Marketplace is the one deliberately-online piece, analogous to how npm requires the registry to install a package but not to run one already installed.

### 3.4 Creator SDK / Creator Studio

The SDK is the typed surface Companion authors write against (Intents, Capabilities, Lifecycle hooks, Component Registry, state). Studio is the no-code authoring tool built on top of it — see §11, Studio does not write runtime files directly, it compiles to them.

## 4. Security Model

Three problems drive this section: (a) Companions can request powerful things (shell execution, mouse control, clipboard, file access); (b) Companions are third-party code, potentially from an open marketplace; (c) the runtime must remain trustworthy without requiring every user to read source code before installing.

### 4.1 Sandboxed execution

`logic.ts` never runs as raw Node.js with ambient OS access. It runs inside an embedded, restricted JS engine hosted in the Rust process (`companion_host/`, backed by `rquickjs` or equivalent — no filesystem, process, or network access by default). The only way out of the sandbox is emitting an **Intent** (§6) across the **IPC boundary** (§10).

### 4.2 Permission Broker

Every Intent is checked against the manifest-declared and user-approved permission set before the Intent Translator executes it. Denials are logged. Grants are revocable at runtime, not just at install time.

### 4.3 Signed Packages (§9) and the IPC boundary (§10) close the remaining gaps: signature verification happens at install, and no Plugin can reach Host internals or the OS except through the mediated IPC/Intent path.

## 5. State Engine

The single owner of synchronization logic — previously this was scattered across "the WebSocket layer," which made it impossible to add offline resync, rollback, or a future debugger without touching networking code.

- **Desktop side (authoritative):** owns state storage, subscription management (which Companion/session is watching what), JSON-patch generation (RFC 6902-style) against the previous snapshot, rollback, replay, and version history.
- **Mobile side (client):** applies incoming patches to its local tree, keeps a short rolling history so a reconnect after a network blip can request "everything since version N" instead of a full resend.
- **Transport carries opaque bytes only.** It does not know what a patch is — that keeps §8's pluggable-transport goal honest.
- **Renderer never talks to Transport.** It only reads current state from the client State Engine, one hop removed.

The desktop-side version/history mechanism is also the foundation for **Live Inspector** (§12) — time-travel debugging is "replay the same history the State Engine already keeps."

## 6. Capability System vs. Permission System

These answer two different questions and must not be conflated:

| | Question | Granted by | Example |
|---|---|---|---|
| **Capability** | What does this device/environment *actually support*? | Detected fact | OBS is running; phone has NFC |
| **Permission** | What is this Companion *allowed* to do? | User grant | "Allow Execute Shell" |

**Desktop capabilities** are detected integrations — a small detector plugin per integration (OBS, Spotify, VS Code, Unity, Discord, Chrome, …) reports whether that integration is present/reachable. **Mobile capabilities** are hardware facts (camera, NFC, flashlight, biometrics, GPS, gyroscope, accelerometer).

A Companion declares `requiredCapabilities` and `optionalCapabilities` in `capabilities.json` (§9). The runtime computes install/activation compatibility from this before the user ever sees a permission prompt — a Companion that needs OBS simply doesn't activate (or install, per Studio warning) on a machine without OBS. Optional capabilities degrade gracefully in the UI (e.g., a "flash" button that just doesn't render if no flashlight capability is present) rather than crashing.

## 7. Trigger System (App Detection)

`triggers.json` (§9) supports, beyond simple process-name matching:

process name · window title · window class · URL match · MIME type · file extension · protocol handler · manual activation · custom detector plugin

**Per-OS reality check, documented rather than hidden:**
- **Windows** — `GetForegroundWindow` + process/window enumeration covers process name, window title, and window class cleanly.
- **macOS** — Accessibility API / `NSWorkspace` covers the same set with a one-time permission grant.
- **Linux** — X11 supports the same introspection as Windows/macOS. **Wayland deliberately restricts foreign-window introspection for security** — there is no general fix for this short of compositor-specific protocols that aren't universally supported. The documented fallback is XWayland compatibility where available, plus **manual activation** (the user pins a Companion regardless of detection).
- **URL / MIME-type triggers** (e.g., "Chrome + youtube.com" → activate the YouTube Companion) **cannot be derived from window-title scraping alone** — Chrome's window title is not a reliable URL signal. This trigger class has a documented hard dependency on an **optional browser-extension bridge** (a small extension using native messaging to report the active tab URL to the desktop runtime). Companions that declare a URL trigger implicitly require that bridge to be installed; the runtime surfaces this as a one-time setup step rather than pretending it works out of the box.

Custom detector plugins let third parties add new trigger sources (e.g., a game engine plugin that reports "level loaded") without modifying the runtime — this is the same extension mechanism AppDetectors themselves use internally.

## 8. Transport Layer

A narrow interface — `connect()`, `send(bytes)`, `onMessage(bytes)`, `disconnect()` — with **WebSocket as the only v1 implementation**. USB, Bluetooth, WebRTC, and an Enterprise Relay (for cross-network/enterprise deployments) are documented future implementations of the *same* interface, not separate protocols requiring separate State Engine or IPC logic. This is what makes "add Bluetooth support" a Beta/SDK-Maturity-phase task confined to one module instead of a rearchitecture.

## 9. Package Format, Signing, and Runtime Compatibility

Full schema in [PACKAGE_FORMAT.md](PACKAGE_FORMAT.md). Summary of what's new versus a naive "just a manifest + layout" format:

- **Signing**: `manifest.json` carries `checksum` (SHA-256 of the package contents), `signature`, `publisherIdentity`, and `verificationStatus`. Unsigned packages install with a persistent warning, never silently. "Verified Publisher" is a Marketplace-side program (Public roadmap phase), not a runtime concept beyond checking the signature is present and valid.
- **Runtime compatibility**: `requiresRuntime` (a semver range, e.g. `>=1.2.0`) is tracked separately from `sdkVersion`. This lets the *runtime* evolve (new Intents, new Capability types) without breaking Companions that only use SDK features already stable at their `sdkVersion`.
- **Capabilities**: a new `capabilities.json` alongside `permissions.json` (§6).
- **Triggers**: `triggers.json` expanded per §7.

## 10. IPC Layer

A controlled boundary: `Runtime ↔ Host ↔ Plugins ↔ OS`. Plugins (individual Companion logic instances running inside `companion_host/`) never call Host internals or OS APIs directly. Every outbound action is an **Intent** message (§6/§9's Capability+Permission gate applies here); every inbound event (state subscription updates, lifecycle calls) arrives the same way. This is the mechanism that makes sandboxing (§4.1) actually enforceable — it's an architectural boundary, not a coding convention that a careless Companion author could bypass.

## 11. Companion Lifecycle

Formal states, each with an SDK hook, replacing the implicit "it's just running or it isn't" model:

```
Install → Enable → Load → Activate ⇄ Suspend/Resume → Deactivate → Unload → (Update | Remove)
```

| State | Hook | Meaning |
|---|---|---|
| Install | `onInstall` | Package validated, signature checked, Capability compatibility computed |
| Enable | `onEnable` | User has granted requested Permissions |
| Load | `onLoad` | Sandboxed JS context created |
| Activate | `onActivate` | A Trigger matched; Companion is foreground on the phone; State Engine subscription opens |
| Suspend | `onSuspend` | Trigger no longer matches / app lost focus; UI paused, subscription held |
| Resume | `onResume` | Trigger matches again without a full reload |
| Deactivate | `onDeactivate` | Subscription closes, UI torn down |
| Unload | `onUnload` | JS context destroyed |
| Update | `onUpdate` | New version installed; migration hook for persisted settings |
| Remove | `onRemove` | Full cleanup |

## 12. Companion Studio Compiles (doesn't hand-edit runtime files)

```
Studio Project (visual graph state, draft assets)
    ▼  Compiler
Companion Package (manifest.json, layout → VCT source, compiled logic.ts, capabilities.json, permissions.json — signed)
    ▼
Runtime
```

Studio is an IDE; the Runtime only ever installs/loads compiled, validated, (optionally) signed Packages. This guarantees every Companion the Runtime ever sees — whether hand-authored or Studio-built — went through the same validation path.

## 13. Virtual Companion Tree (VCT)

The Renderer never consumes `layout.json` directly. Companion Package → **Virtual Companion Tree** (a normalized, structural, renderer-agnostic tree) → Renderer → React Native Component Registry. This indirection is what makes patch-based diffing tractable and keeps the door open for a future non-RN renderer without redesigning the sync model.

## 14. Live Inspector (future — SDK Maturity phase, not built now)

A DevTools-style debug channel: Studio attaches to a running Companion over an IPC debug channel; selecting an element on the phone highlights the corresponding VCT node in Studio; property edits round-trip through the State Engine as ordinary patches. No rebuild, no restart, no emulator. This is achievable specifically because §5 (State Engine history/versioning) and §10 (IPC) already exist as first-class subsystems rather than being invented later.

## 15. Discovery and Pairing

QR code encodes `ip:port` + a one-time pairing token directly — **mDNS/Bonjour is a same-network convenience layer, not the primary mechanism**, because corporate networks, guest Wi-Fi client isolation, and some Android OEMs restrict or block mDNS. Manual IP entry is the documented fallback when even QR scanning isn't convenient (e.g., pairing over a video call for support purposes).

Key exchange (ECDH) happens during pairing; the session moves to TLS with trust-on-first-use certificate pinning, the same trust model as SSH.

## 16. Performance Goals

- UI patch latency under 30ms on LAN.
- Low battery usage on mobile (patch-based sync avoids polling).
- Minimal desktop memory footprint (Tauri/Rust over Electron).
- Fast startup, hot-reloadable Companion content (nothing is compiled client-side — the RN shell is installed once; all Companion UI is data pushed at runtime).

## 17. Document Map

- [PACKAGE_FORMAT.md](PACKAGE_FORMAT.md) — Companion folder/manifest schema, signing, capabilities, triggers
- [SDK_SPEC.md](SDK_SPEC.md) — Intent catalog, Capability declarations, Lifecycle hooks, Component Registry, VCT
- [API_SPEC.md](API_SPEC.md) — Transport interface, State Engine protocol, IPC envelope
- [DATA_MODELS.md](DATA_MODELS.md) — core entities
- [SEQUENCE_DIAGRAMS.md](SEQUENCE_DIAGRAMS.md) — pairing, trigger→activate, Intent dispatch, Studio publish, Live Inspector
- [UX_WIREFRAMES.md](UX_WIREFRAMES.md) — pairing, home/switcher, permission prompt, Studio canvas, Live Inspector
- [ROADMAP.md](ROADMAP.md) — MVP → Beta → Public → Marketplace Growth → SDK Maturity → Enterprise

## 18. Implementation Status (MVP)

What's actually running today, versus what's documented above as the target design. Kept as one running list so it doesn't drift silently out of sync with the code — update this section whenever a stub becomes real.

**Real:**
- `desktop-runtime/src-tauri/src/companion_host/` — `loader.rs` discovers Companion packages on disk (parses `manifest.json` + `layout.json` + `capabilities.json`, skips invalid folders with a warning) and instantiates that Companion's logic: if the package has a `logic.js` file, it's run for real in `js_logic.rs` (an embedded `boa_engine` JS interpreter, one per Companion on its own OS thread, talking to `state_engine` over an mpsc channel); otherwise it falls back to one of two hardcoded Rust adapters in `logic.rs` (`MediaRemoteLogic`, `ObsStreamDeckLogic`) for the two bundled examples. See divergence #1 for what "real" doesn't mean yet. `compiler.rs` is the **generic** `layout.json` → VCT compiler: walks the abstract Card/Label/Grid/Button/Toggle/Slider/ProgressBar/List tree, resolves `props.bind` against a Companion's live state, expands `List` over a bound array with `{item.key}` placeholder substitution, and maps each abstract node to a concrete `{id, type, props, children}` node the mobile Renderer understands.
- `desktop-runtime/src-tauri/src/marketplace.rs` — a local HTTP server (`127.0.0.1:1421`, via `warp`) with one route, `GET /install?id=&url=`: downloads a `.zip` from `url`, extracts it into the Companions directory as `<id>/`, and calls `StateEngine::scan_companions()` to hot-load it — no restart needed. `companion-studio/web` (a real Tauri+React app, not the placeholder described in earlier drafts of this section) is a working visual builder: click-to-add Card/Label/Button/Slider/Toggle/Grid components, a property panel (bind paths, intents, colors/fonts), a Monaco-based `logic.js` editor, and an **Export Package (.zip)** button that produces a `manifest.json`/`layout.json`/`logic.js`/`capabilities.json`/`triggers.json`/`permissions.json` zip — this is what `marketplace.rs`'s `url` ultimately points at once uploaded. `marketplace/` (React+Supabase) is a real, deployable marketplace frontend: auth, publish (uploads the zip + screenshots to Supabase Storage, inserts a DB row), browse/search, and an Install button that calls the `marketplace.rs` endpoint above. See divergence #7 for the security issue in that endpoint, and divergence #8 for how this relates to the CLI bundle format described earlier in this document.
- `desktop-runtime/src-tauri/src/capabilities/` — a hardcoded availability table (`is_available`) standing in for real detector plugins, plus `first_unmet_requirement` which checks a package's declared `required` capabilities against it. **A Companion whose required capability isn't available doesn't load at all** — this is a real gate now, not a stub, even though "detection" is a fixed table rather than actually checking whether Spotify/OBS are running.
- `desktop-runtime/src-tauri/src/permission_broker/` — every Intent dispatch now passes through `permission_broker::check`, which auto-grants and logs (there's no grant/deny UI yet — that's Beta phase per `docs/ROADMAP.md`). The chokepoint is real; only its policy (always-allow) is a placeholder.
- `desktop-runtime/src-tauri/src/state_engine/` — on startup, loads **every** discovered package that passes both the capability check and has a matching logic adapter (not just the first one), and can switch which loaded Companion is active via a `system.selectCompanion` Intent (see [SDK_SPEC.md](SDK_SPEC.md#system--runtime-control-not-companion-logic)) — the manual-trigger equivalent, since there's no automatic app-detection yet (divergence #6). Every snapshot now also carries `companions: [{id, name}]` and `activeId` so the mobile switcher UI has something to render. Still sends every update as a full snapshot rather than diffing — §5's rollback/replay/patch generation don't exist yet.
- `desktop-runtime/src-tauri/src/transport/ws/` — a real WebSocket server (`0.0.0.0:51337`) satisfying the Transport shape from §8: sends the current snapshot to each newly connected device, parses inbound `{ intent, value? }` messages, and broadcasts the resulting snapshot to every connected device via a `tokio::sync::broadcast` channel. Unchanged by the multi-Companion work above — it stays a dumb pipe to `state_engine`, which is exactly the point of the layering.
- `mobile-runtime/` — an Expo/React Native app (`app/index.tsx`) with a manual IP-entry connect flow, a Companion switcher row (renders when more than one Companion is loaded, tapping one sends `system.selectCompanion`), `src/transport/ws/WsTransport.ts` (Transport client), `src/state_engine/StateStore.ts` (State Engine client — applies `full_sync`/`patch` messages, tracks `companions`/`activeId`), and `src/renderer/` (`VctRenderer.tsx` walks the VCT, `ComponentRegistry.tsx` maps VCT `type` strings to RN components, including `SidekickLabel` for generic inline text).
- `companion-sdk/cli/index.js` — `validate <path>` (checks a Companion folder against `companion-sdk/schema/*.json` with `ajv`), plus **`pack <path> [outFile]`** and **`unpack <bundle> [outDir]`**: the MVP export/import mechanism (see [PACKAGE_FORMAT.md](PACKAGE_FORMAT.md#companion-bundle-export-format) for the bundle format) — `pack` validates then bundles a Companion folder into one `.sidekick-companion.json` file; `unpack` reverses it and re-validates. This is the "export/upload/download/import" loop from the platform vision, minus the Marketplace website itself (explicitly deferred) and a visual Studio GUI (not started — see below).

**Documented interface only (doc-comment stubs, no logic yet):** `app_detector/`, `pairing/`, `ipc/`, `intents/`, `signing/`, `api/` on the desktop side; the desktop tray/frontend (`desktop-runtime/src/`, though it now has a real static status page at `src/index.html`, just no interactivity).

**Known divergences from the target spec above, and why:**

1. **Companion execution is real but not sandboxed.** When a package has `logic.js`, `js_logic.rs` genuinely runs it (Boa, a real JS engine) — this is further along than earlier drafts of this section suggested. But it is **not** the sandboxed model §4.1 describes: the script's `apply_intent`/`state` functions run with no Capability or Permission check inside `js_logic.rs` itself, and the one host binding exposed to JS — `Sidekick.pressSystemKey(name)` — calls real OS keyboard injection (`enigo`) directly, with **no gate at all**. `permission_broker::check` runs one level up, in `state_engine`, before `apply_intent` is invoked, and currently always allows — so today, nothing stops a Companion's `logic.js` from injecting arbitrary keystrokes. This matters more than it did when logic was two hardcoded, auditable Rust files: once Companions can be authored by anyone (Companion Studio), packaged as a zip, and installed from a URL (`marketplace.rs`), `logic.js` is untrusted code with real OS access and no sandbox boundary yet. Building the actual Capability/Permission-gated `ipc`/`intents` boundary in front of `Sidekick.*` bindings — not just before `apply_intent` — is the single most important next step, more so than before.
2. **The VCT vocabulary is defined in exactly one place**: `companion_host/compiler.rs` maps abstract types (Card/Label/Grid/Button/Toggle/Slider/ProgressBar/List, per [SDK_SPEC.md](SDK_SPEC.md) §7) to the concrete `mobile-runtime/src/renderer/ComponentRegistry.tsx` vocabulary (RN primitives + `Sidekick*` composites), and flattens `{ onPress: { intent, value } }` into the `onPressIntent`/`onChangeIntent` convention `VctRenderer.tsx` reads. Any component type the compiler doesn't recognize renders as a visible `[Unsupported: <type>]` placeholder rather than crashing or silently dropping — `Chart`/`Terminal`/`Joystick`/`Touchpad`/`Keyboard`/`TextField`/`ColorPicker`/`Modal`/`Tabs`/`CameraView`/`QRScanner`/`CustomCanvas`/`Notification`/`Image` all fall into this bucket today.
3. **No real `Slider` component exists on mobile**, so the compiler synthesizes a progress bar plus a `-`/`+` button pair with the target value pre-computed server-side (Buttons don't get a live value injected by the renderer the way `Switch`/`Toggle` do). A real slider (native or JS-only, for Expo web compatibility) would let the compiler drop this workaround.
4. **`layout.schema.json` still doesn't require an `id` per node** — the compiler assigns one at compile time (`next_id()` in `compiler.rs`), so hand-authored `layout.json` never needs to carry one. This is fine as long as compilation always happens server-side, which is true today.
5. **List templating only supports whole-string `"{item.key}"` placeholders**, not partial-string interpolation (e.g. `"Now playing: {item.name}"` doesn't work, only `"{item.name}"` alone does). Adequate for `obs-stream-deck`'s scene list; would need a small regex-based substitution to go further.
6. **No automatic app-detection/trigger matching yet.** Switching the active Companion is manual only, via `system.selectCompanion` sent from the phone's switcher UI — there's no process/window detection driving it automatically, and no `triggers.json` matching happens at all. Both example Companions load and are switchable today (capability checks both pass against the hardcoded table in #7 below), which is an improvement over earlier drafts of this section where only the alphabetically-first one ever rendered.
7. **Capability "detection" is a hardcoded table** (`capabilities::is_available`), not real process/window/hardware detection — `spotify`/`obs`/`haptics`/`flashlight` are hardcoded `true`, everything else `false`. This proves the gating shape (an unmet-requirement Companion genuinely won't load) without real detectors existing yet.
8. **Permission enforcement is real but has no policy** — `permission_broker::check` is called for every Intent and could deny, but always returns `true`. There's no grant/deny/revoke UI (Beta-phase work) and no per-Intent permission-id mapping enforced yet (a Companion's `permissions.json` isn't cross-checked against the Intents it actually calls).
9. **The "import a downloaded Companion" flow is now wired end-to-end for the zip/Marketplace path** — `marketplace.rs`'s `/install` route downloads a zip, extracts it into the Companions directory, and calls `StateEngine::scan_companions()` to hot-load it without a restart. What's still true from earlier drafts of this note: the target directory is the same fixed relative path as `main.rs`'s constant (`../../example-companions` — a repo-relative path, not a persistent user-writable one), so an "installed" Companion lives next to the two bundled reference examples rather than in a proper per-user data directory. Fixing that is a path-configuration change, not a design change.
10. **There are now two different, incompatible "export a Companion" formats**, and they disagree with each other:
    - **`companion-sdk/cli`'s `pack`/`unpack`** (§ above, [PACKAGE_FORMAT.md](PACKAGE_FORMAT.md#companion-bundle-export-format)) produce/consume a single `.sidekick-companion.json` file with inlined, schema-validated fields.
    - **Companion Studio's "Export Package (.zip)"**, what `marketplace.rs` and the Marketplace frontend actually use, produces a real `.zip` archive with separate files and a `logic.js` (not `logic.ts`).

   The zip path is the one actually wired into a working product loop (Studio → Marketplace → install), so it should be treated as primary; the CLI bundle format is a secondary/manual-testing convenience at best today. Companion Studio's exported `manifest.json`/`capabilities.json`/`triggers.json` were not schema-conformant as of this writing (missing required manifest fields, `triggers` embedded in `manifest.json` instead of its own file, `capabilities.json` shaped as an array instead of `{required, optional}`) — this has been fixed in `companion-studio/web/src/App.tsx`'s `generateExport()` to match `companion-sdk/schema/*.json`, but the two formats existing at all is still worth resolving deliberately (most likely: retire the JSON-bundle CLI format, or repoint `sidekick-cli pack`/`unpack` at zip too).
11. **`marketplace.rs`'s `/install` endpoint has no auth and permissive CORS** (`allow_any_origin()`). It's a local HTTP server that, given any `id`/`url`, downloads and extracts a zip onto disk and hot-loads it as a Companion. Because CORS is wide open, **any website the user has open in a browser can call `http://127.0.0.1:1421/install?id=...&url=...`** and this server will comply — there's no signature check, no user confirmation prompt, and no origin restriction. This is a real local-attack-surface issue once this endpoint ships, not just a hardening nice-to-have: at minimum it needs to restrict CORS to the actual Marketplace origin and require some form of user confirmation (a desktop-side prompt, matching §4/§9's signed-package-warning intent) before writing anything to disk.
