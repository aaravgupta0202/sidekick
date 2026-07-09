//! Per-OS active-window / active-app detection.
//! See docs/ARCHITECTURE.md §7 (Trigger System / App Detection) for the
//! per-platform feasibility notes, notably the Wayland introspection limitation.
//!
//! Expected shape (not yet implemented):
//!   trait AppDetector { fn poll(&self) -> ActiveAppContext; }
//! with `windows.rs`, `macos.rs`, `linux.rs` implementations selected at
//! compile time, plus a plugin-loading path for third-party custom detectors.

// mod windows;
// mod macos;
// mod linux;
