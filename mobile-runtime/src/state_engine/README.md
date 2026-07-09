# State Engine (mobile client)

Applies `STATE_PATCH`/`STATE_SYNC` messages to a local state tree; keeps a short rolling history so a reconnect can send `RESYNC_REQUEST { sinceVersion }` instead of forcing a full resync. See `docs/ARCHITECTURE.md` §5 and `docs/API_SPEC.md` §3. This is the only module the Renderer reads state from — it never talks to `transport/` directly.
