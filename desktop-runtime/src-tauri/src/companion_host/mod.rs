//! Companion Host — see docs/ARCHITECTURE.md §4.1 (sandboxed execution) and
//! §11 (Lifecycle). The sandboxed-JS-engine part described there is not
//! implemented yet — see `loader.rs`'s module doc comment for the current
//! MVP stand-in (hardcoded Rust `CompanionLogic` adapters instead of
//! running a Companion's real `logic.ts`).
//!
//! What *is* implemented: discovering Companion packages on disk
//! (`loader.rs`) and compiling their `layout.json` into a Virtual Companion
//! Tree against a Companion's live state (`compiler.rs`).

pub mod compiler;
pub mod js_logic;
pub mod loader;
pub mod logic;

pub use logic::CompanionLogic;
