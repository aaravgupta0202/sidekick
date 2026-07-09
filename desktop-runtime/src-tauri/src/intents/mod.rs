//! Intent Translator — see docs/ARCHITECTURE.md §6, docs/SDK_SPEC.md §1-2.
//!
//! Maps an Intent name (e.g. "media.playPause") emitted by Companion logic
//! to a concrete per-OS implementation in `api/`. This is the only
//! translation point from the SDK's request(name, params) surface to real
//! OS calls — Companions never see `api/` directly.
