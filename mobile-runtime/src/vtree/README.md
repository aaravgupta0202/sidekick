# Virtual Companion Tree (VCT)

Builds the renderer-agnostic Virtual Companion Tree from synced `layout.json`-derived state (`docs/ARCHITECTURE.md` §13, `docs/SDK_SPEC.md` §8). `renderer/` walks this tree — it never walks raw `layout.json` or State Engine patches directly. This indirection is what keeps a future non-RN renderer from requiring changes to the sync model.
