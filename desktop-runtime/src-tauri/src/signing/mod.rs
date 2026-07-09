//! Package signature/checksum verification — see docs/ARCHITECTURE.md §9,
//! docs/PACKAGE_FORMAT.md (manifest `checksum`/`signature`/`publisherIdentity`).
//!
//! Verifies a Companion Package's SHA-256 checksum and signature at install
//! time; unsigned packages are always allowed but surface a persistent
//! warning rather than being blocked (see docs/SEQUENCE_DIAGRAMS.md §4).
