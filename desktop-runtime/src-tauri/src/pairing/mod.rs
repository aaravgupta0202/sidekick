//! QR pairing + ECDH key exchange. See docs/ARCHITECTURE.md §15 and
//! docs/API_SPEC.md §5 (Pairing Handshake) for the full protocol.
//!
//! Owns: pairing token generation, QR payload encoding (ip/port/token),
//! ECDH session key derivation, PairingRecord persistence (docs/DATA_MODELS.md).
