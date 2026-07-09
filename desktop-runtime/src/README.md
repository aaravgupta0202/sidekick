# Desktop Frontend

TS frontend rendered inside the Tauri webview: tray UI, pairing QR display, permission-approval prompts, installed-Companion manager. Talks to the Rust backend (`../src-tauri/`) over Tauri's IPC, not the Companion IPC layer described in `docs/API_SPEC.md` §4.
