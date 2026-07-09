# Roadmap

Six phases. Each phase is scoped to specific subsystems from [ARCHITECTURE.md](ARCHITECTURE.md) reaching a specific maturity level — nothing here is "build everything a little," each subsystem has one phase where it's the focus.

## MVP

Prove the core loop end-to-end on one platform.

- **Platform:** Windows only.
- **Pairing:** manual QR only, no mDNS yet.
- **Transport:** WebSocket, the only implementation.
- **State Engine:** patch generation + application only — no rollback, replay, or history.
- **Intent System:** small hardcoded catalog (media controls, notifications, clipboard).
- **IPC Layer:** in place as the only path from Plugin to OS (not bolted on later).
- **Capability System:** 1–2 hardcoded desktop capabilities (e.g. Spotify, generic media session) — no plugin-based detector loading yet.
- **Permissions:** basic grant/deny UI, no revocation UI yet.
- **Lifecycle:** all ten hooks defined in the SDK; minimally wired (Suspend/Resume may be a no-op passthrough initially).
- **Packages:** unsigned only, warning shown.
- **Triggers:** process-name matching only.
- **Companions:** 1–2 hand-authored examples (Media Remote). No Studio.

## Beta

Cross-platform + the creator tooling story becomes real.

- **Platform:** add macOS and Linux AppDetectors (Wayland limitation documented, X11/manual fallback shipped).
- **Triggers:** add window title, window class, manual activation, and the custom-detector-plugin API.
- **Capability System:** real per-app detector plugins (OBS, VS Code, Discord, Unity, Chrome window-level detection).
- **Permissions:** full UI including runtime revocation.
- **State Engine:** rollback, replay, versioned history.
- **Companion Studio v1:** Project → Compiler → Package pipeline, drag-and-drop canvas, logic graph, QR test.
- **Signing:** self-signed developer certs; `requiresRuntime` enforcement begins.

## Public

Open the marketplace.

- **Marketplace + Package Registry** go live as the first genuinely-online-required piece (browsing/publishing only — installed Companions still run fully offline).
- **Community publishing + review pipeline.**
- **Developer Portal v1** (publisher accounts, key management for signing).
- **URL / MIME-type / protocol-handler triggers** via the browser-extension bridge.
- **Verified Publisher** badges (marketplace-side program on top of existing signatures).

## Marketplace Growth

- Ratings, search, categories.
- Creator analytics (install counts, crash/error reports surfaced to publishers).
- CI/CD for publishing: automatic lint/schema-validate/sign on submit.

## SDK Maturity

- **Live Inspector** — DevTools-style live debugging (see [ARCHITECTURE.md §14](ARCHITECTURE.md#14-live-inspector-future--sdk-maturity-phase-not-built-now)).
- Third-party AppDetector and Trigger plugins promoted to a first-class, documented extension point (not just internal dogfooding).
- Additional Transport implementations: Bluetooth, USB (offline/no-Wi-Fi pairing scenarios).
- Hardened `requiresRuntime`/`sdkVersion` compatibility guarantees (deprecation policy, migration tooling).

## Enterprise

- Fleet policy management (org-wide permission/capability policy).
- Signed-only enforcement mode (unsigned packages blocked outright, not just warned).
- On-prem Package Registry mirror.
- WebRTC / Enterprise Relay transport for cross-network deployments (e.g., VPN'd or segmented corporate networks where LAN discovery doesn't reach).
- Audit logging built on the State Engine's existing history mechanism.
