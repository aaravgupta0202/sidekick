//! Per-OS API implementations — keyboard, mouse, clipboard, notifications,
//! shell, files, media, window/app info, system info, network, etc.
//! Invoked only by intents::translate; never called directly by
//! companion_host or any Plugin. See docs/SDK_SPEC.md §2 (Intent Catalog)
//! for the full permission-family/Intent mapping this module implements.
