# API Specification

Three protocol layers, from the wire up: Transport, State Engine sync, and the IPC envelope used inside the desktop process. See [ARCHITECTURE.md §5, §8, §10](ARCHITECTURE.md) for the design rationale.

## 1. Transport Interface

Every Transport implementation (WebSocket v1; USB/Bluetooth/WebRTC/Enterprise Relay later) satisfies the same contract. Nothing above this layer knows which implementation is active.

```ts
interface Transport {
  connect(target: TransportTarget): Promise<void>;
  send(bytes: Uint8Array): void;
  onMessage(handler: (bytes: Uint8Array) => void): void;
  disconnect(): void;
}
```

`TransportTarget` is implementation-specific (WebSocket: `{ host, port }`; USB: device path; Bluetooth: paired device id). The Transport layer moves opaque bytes — it has no knowledge of patches, Intents, or pairing state.

### 1.1 WebSocket v1 implementation

- Desktop runs the WS server (`desktop-runtime/src-tauri/src/transport/ws/`), bound to a LAN-only address.
- Mobile is the WS client (`mobile-runtime/src/transport/ws/`), with automatic reconnect + exponential backoff.
- Wire format: newline-delimited JSON frames (binary framing may replace this post-MVP for the media-heavy Component types like `CameraView`).

## 2. Message Envelope (carried over Transport)

```json
{ "type": "STATE_PATCH", "id": "uuid", "ts": 1730000000000, "payload": { } }
```

| `type` | Direction | `payload` |
|---|---|---|
| `HELLO` / `PAIR` | both | pairing handshake, public key exchange |
| `STATE_SYNC` | desktop → mobile | full state snapshot + version number |
| `STATE_PATCH` | desktop → mobile | JSON Patch (RFC 6902) array + resulting version number |
| `RESYNC_REQUEST` | mobile → desktop | `{ sinceVersion }` — requested on reconnect; desktop replies with buffered patches from its State Engine history or falls back to `STATE_SYNC` if history doesn't reach that far back |
| `ACTION` | mobile → desktop | `{ nodeId, eventName, args }` — a UI interaction |
| `API_CALL` | desktop-internal | Intent dispatch, see §3 |
| `API_RESULT` | desktop-internal | Intent result |
| `NOTIFY` | desktop → mobile | toast/notification to display |
| `HAPTIC` | desktop → mobile | vibration pattern |
| `ERROR` | both | `{ code, message }` |

## 3. State Engine Protocol

Owned entirely by the State Engine (desktop authoritative, mobile client) — Transport just carries these messages, it doesn't interpret them.

- **Subscribe**: implicit on `STATE_SYNC` receipt — a connected mobile client is subscribed to the active Companion's state until it disconnects or the Companion deactivates.
- **Patch generation**: desktop-side State Engine diffs the previous snapshot against the new one after any `state.set()` call, producing a `STATE_PATCH`.
- **Patch application**: mobile-side State Engine applies the patch to its local tree; failure to apply (e.g., version gap) triggers a `RESYNC_REQUEST`.
- **Rollback / Replay**: desktop-side only (Beta phase). The State Engine's version history is a log of past patches; rollback re-applies the inverse patch, replay re-emits a historical patch sequence. This log is also what powers Live Inspector time-travel ([ARCHITECTURE.md §14](ARCHITECTURE.md#14-live-inspector-future--sdk-maturity-phase-not-built-now)).
- **Versioning**: every snapshot/patch carries a monotonic version number scoped to the active Companion session.

## 4. IPC Envelope (Runtime ↔ Host ↔ Plugin ↔ OS)

Internal to the desktop process — this is the boundary that makes sandboxing real (see [ARCHITECTURE.md §10](ARCHITECTURE.md#10-ipc-layer)). Plugins (sandboxed Companion instances) never call anything except through this envelope.

```json
{ "type": "API_CALL", "id": "uuid", "intent": "media.playPause", "params": {} }
```

Runtime-side handling order for an inbound `API_CALL`:

1. **Capability Check** — does the underlying Capability exist on this machine/device? Reject with `ERROR` (`code: "capability_unavailable"`) if not.
2. **Permission Broker** — is the mapped permission granted for this Companion? Reject with `ERROR` (`code: "permission_denied"`) if not.
3. **Intent Translator** — dispatch to the per-OS implementation in `api/`.
4. Reply with `API_RESULT` `{ id, ok: true, result }` or `{ id, ok: false, error }`.

Lifecycle hook invocations (`onActivate`, `onSuspend`, …) and state subscription callbacks cross this same IPC boundary inbound to the Plugin, keeping the Plugin's only I/O surface as: emit Intents out, receive lifecycle/state events in.

## 5. Pairing Handshake

1. Desktop displays a QR code encoding `{ ip, port, pairingToken }` (mDNS is an optional same-network discovery convenience layered on top, not required — see [ARCHITECTURE.md §15](ARCHITECTURE.md#15-discovery-and-pairing)).
2. Mobile scans, opens a Transport connection, sends `PAIR { token, publicKey }`.
3. Desktop verifies the token (single-use, short expiry), responds `PAIR { publicKey }`.
4. Both sides derive a shared session key via ECDH; subsequent traffic is TLS with trust-on-first-use pinning of the derived certificate.
5. Desktop persists a `PairingRecord` (see [DATA_MODELS.md](DATA_MODELS.md)) for automatic reconnection without re-pairing.
