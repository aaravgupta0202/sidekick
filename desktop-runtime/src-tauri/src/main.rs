#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

// Subsystem modules — see docs/ARCHITECTURE.md for the layered design each
// one implements. Most are still documented interfaces (doc-comment stubs);
// companion_host, state_engine, and transport::ws hold the first real MVP
// implementation (see docs/ROADMAP.md "MVP" phase and docs/ARCHITECTURE.md
// §18 for what's intentionally deferred).
mod api;
mod app_detector;
mod capabilities;
mod companion_host;
mod intents;
mod ipc;
mod pairing;
mod permission_broker;
mod signing;
mod state_engine;
mod transport;
mod marketplace;

use state_engine::StateEngine;
use std::path::Path;

const TRANSPORT_ADDR: &str = "0.0.0.0:51337";
const TRANSPORT_PORT: u16 = 51337;

/// Best-effort LAN IP so the status page can show users what to type into
/// the mobile app, instead of making them go find it in `ipconfig`/System
/// Settings themselves. Works by asking the OS which local interface it
/// would route through to reach the public internet — that's normally the
/// LAN-facing adapter (Wi-Fi/Ethernet), without needing to enumerate every
/// interface or add a networking dependency for it.
#[tauri::command]
fn get_local_ip() -> String {
    use std::net::UdpSocket;
    let probe = || -> std::io::Result<String> {
        let socket = UdpSocket::bind("0.0.0.0:0")?;
        socket.connect("8.8.8.8:80")?;
        Ok(socket.local_addr()?.ip().to_string())
    };
    probe().unwrap_or_else(|_| "Unavailable — check your network connection".to_string())
}

#[tauri::command]
fn get_transport_port() -> u16 {
    TRANSPORT_PORT
}

// Relative to the running binary's working directory — `tauri dev` runs
// from `src-tauri/`, so this resolves to `sidekick/example-companions`.
// Real "download a Companion and import it" support means pointing this at
// a user-writable, persistent directory instead (docs/ARCHITECTURE.md §18).
pub const COMPANIONS_DIR: &str = "../../example-companions";

#[tokio::main]
async fn main() {
    let state = StateEngine::new(Path::new(COMPANIONS_DIR));

    let ws_state = state.clone();
    tokio::spawn(async move {
        transport::ws::run_server(ws_state, TRANSPORT_ADDR).await;
    });

    #[cfg(target_os = "windows")]
    {
        let ble_state = state.clone();
        tokio::spawn(async move {
            if let Err(e) = transport::bluetooth::run_server(ble_state).await {
                eprintln!("Bluetooth server failed: {:?}", e);
            }
        });
    }

    let marketplace_state = state.clone();
    tokio::spawn(async move {
        marketplace::run_server(marketplace_state, 1421).await;
    });

    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![get_local_ip, get_transport_port])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
