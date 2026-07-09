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
pub mod bluetooth;
