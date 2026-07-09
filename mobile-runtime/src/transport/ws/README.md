# Transport — WebSocket client

Client-side implementation of the Transport interface (`docs/API_SPEC.md` §1), in [`WsTransport.ts`](WsTransport.ts). Satisfies the same `connect`/`send`/`onMessage`(via handler callbacks)/`disconnect` shape as `desktop-runtime/src-tauri/src/transport/ws/`; USB/Bluetooth/WebRTC clients are future siblings of this folder, not replacements for it.

MVP note: reconnect is manual (user re-taps Connect) rather than automatic with exponential backoff — see `docs/ROADMAP.md` MVP phase.
