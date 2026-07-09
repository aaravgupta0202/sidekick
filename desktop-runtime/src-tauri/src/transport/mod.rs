//! Transport Layer — see docs/ARCHITECTURE.md §8 and docs/API_SPEC.md §1.
//!
//! Defines the transport-agnostic interface (`connect`/`send`/`onMessage`/
//! `disconnect`) that every implementation satisfies. WebSocket (`ws/`) is
//! the only v1 implementation; USB/Bluetooth/WebRTC/Enterprise Relay are
//! future implementations of the same trait.
//!
//! Nothing above this layer (State Engine, IPC, Companion Host) may depend
//! on which implementation is active.

pub mod ws;

// trait Transport {
//     fn connect(&mut self, target: TransportTarget) -> Result<(), TransportError>;
//     fn send(&self, bytes: &[u8]);
//     fn on_message(&mut self, handler: Box<dyn Fn(&[u8])>);
//     fn disconnect(&mut self);
// }

// Windows-only: built on the `windows` crate's Bluetooth GATT bindings,
// which don't exist on other targets. Guard here (not just by convention)
// so `cargo build` on macOS/Linux — planned for Beta, see docs/ROADMAP.md —
// doesn't fail trying to compile this module at all.
#[cfg(target_os = "windows")]
pub mod bluetooth;
