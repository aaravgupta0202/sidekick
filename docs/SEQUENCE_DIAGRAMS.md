# Sequence Diagrams

Mermaid source; paste into a mermaid renderer to view. Each diagram cross-references the architecture section it illustrates.

## 1. Pairing

See [ARCHITECTURE.md §15](ARCHITECTURE.md#15-discovery-and-pairing) / [API_SPEC.md §5](API_SPEC.md#5-pairing-handshake).

```mermaid
sequenceDiagram
    participant D as Desktop Runtime
    participant M as Mobile Runtime
    D->>D: Generate one-time pairingToken
    D->>D: Render QR { ip, port, pairingToken }
    M->>M: Scan QR
    M->>D: Transport.connect() + PAIR { token, publicKey }
    D->>D: Verify token (single-use, short expiry)
    D->>M: PAIR { publicKey }
    D->>D: Derive session key (ECDH)
    M->>M: Derive session key (ECDH)
    Note over D,M: Subsequent traffic: TLS, trust-on-first-use pinning
    D->>D: Persist PairingRecord
```

## 2. App Switch → Companion Auto-Activation

See [ARCHITECTURE.md §7](ARCHITECTURE.md#7-trigger-system-app-detection), [§11](ARCHITECTURE.md#11-companion-lifecycle).

```mermaid
sequenceDiagram
    participant OS as OS (window events)
    participant AD as App Detector
    participant RT as Companion Runtime
    participant C as Companion (Plugin)
    participant M as Mobile Runtime
    OS->>AD: foreground window changed
    AD->>AD: Build ActiveAppContext (process, title, class, [url])
    AD->>RT: ActiveAppContext
    RT->>RT: Match against installed Companions' triggers.json
    alt match found, Companion not yet loaded
        RT->>C: onLoad
    end
    RT->>C: onActivate(ctx)
    C->>RT: state.set(...) (initial UI state)
    RT->>M: STATE_SYNC (full snapshot, v0)
    Note over RT,M: Previously active Companion (if any) receives onSuspend/onDeactivate
```

## 3. Button Press → Intent Dispatch → State Patch

See [ARCHITECTURE.md §10](ARCHITECTURE.md#10-ipc-layer), [API_SPEC.md §4](API_SPEC.md#4-ipc-envelope-runtime--host--plugin--os).

```mermaid
sequenceDiagram
    participant M as Mobile Runtime
    participant RT as Runtime (Transport + State Engine)
    participant C as Companion (Plugin, sandboxed)
    participant CAP as Capability Check
    participant PB as Permission Broker
    participant IT as Intent Translator
    participant OS as OS API

    M->>RT: ACTION { nodeId, eventName: "onPress" }
    RT->>C: dispatch bound handler
    C->>RT: request("media.playPause", {}) [API_CALL over IPC]
    RT->>CAP: capability available?
    CAP-->>RT: yes
    RT->>PB: permission granted?
    PB-->>RT: yes
    RT->>IT: translate "media.playPause"
    IT->>OS: platform-specific media key / API call
    OS-->>IT: ok
    IT-->>RT: API_RESULT { ok: true }
    RT-->>C: API_RESULT
    C->>RT: state.set("isPlaying", true)
    RT->>RT: State Engine generates STATE_PATCH (v1)
    RT->>M: STATE_PATCH
    M->>M: apply patch → VCT diff → Renderer update
```

## 4. Marketplace Install

```mermaid
sequenceDiagram
    participant U as User
    participant MP as Marketplace
    participant RT as Desktop Runtime
    participant SG as Signing Verification

    U->>MP: browse / search
    MP-->>U: Companion listing (screenshots, permissions, capabilities, verificationStatus)
    U->>RT: install
    RT->>MP: download package
    MP-->>RT: package bytes
    RT->>SG: verify checksum + signature
    alt unsigned
        RT-->>U: show unsigned-package warning
    end
    RT->>RT: compute Capability compatibility
    alt required capability missing
        RT-->>U: block install, explain missing capability
    else compatible
        RT->>RT: onInstall hook
        RT-->>U: request Permissions
        U->>RT: grant
        RT->>RT: onEnable hook
    end
```

## 5. Companion Studio: Compile → Sign → Publish

See [ARCHITECTURE.md §12](ARCHITECTURE.md#12-companion-studio-compiles-doesnt-hand-edit-runtime-files).

```mermaid
sequenceDiagram
    participant S as Studio (Project editor)
    participant CP as Compiler
    participant SG as Signing
    participant MP as Marketplace

    S->>S: edit Studio Project (visual graph, canvas, assets)
    S->>CP: compile()
    CP->>CP: emit manifest.json, layout.json, logic.ts bundle, capabilities.json, permissions.json, triggers.json
    CP->>SG: sign(package, publisherKey)
    SG-->>CP: checksum + signature
    CP-->>S: Companion Package (ready to test or publish)
    S->>MP: publish(package)
    MP-->>S: listing URL
```

## 6. Live Inspector (future — SDK Maturity phase)

See [ARCHITECTURE.md §14](ARCHITECTURE.md#14-live-inspector-future--sdk-maturity-phase-not-built-now).

```mermaid
sequenceDiagram
    participant S as Studio
    participant RT as Runtime (IPC debug channel)
    participant SE as State Engine (history)
    participant M as Mobile Runtime

    S->>RT: attach(companionSessionId) [debug IPC channel]
    RT->>SE: subscribe to live patch stream
    M->>RT: ACTION (user taps element on phone)
    RT-->>S: forward node selection
    S->>S: highlight matching VCT node
    S->>RT: edit property (debug patch)
    RT->>SE: apply as ordinary STATE_PATCH
    SE->>M: STATE_PATCH
    Note over S,M: No rebuild, no restart, no emulator
```
