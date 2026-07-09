//! IPC Layer — the Runtime ↔ Host ↔ Plugin ↔ OS boundary.
//! See docs/ARCHITECTURE.md §10 and docs/API_SPEC.md §4.
//!
//! Every Companion (Plugin) API_CALL crosses this module on the way to
//! capabilities::check -> permission_broker::check -> intents::translate.
//! Plugins must never reach companion_host internals or api/ directly.
