//! WebSocket implementation of the Transport Layer — the only v1
//! implementation (see docs/ARCHITECTURE.md §8, docs/API_SPEC.md §1.1).
//!
//! Binds a LAN-facing listener and, for each connected mobile device: sends
//! the current State Engine snapshot immediately, forwards inbound Intent
//! messages to the State Engine, and broadcasts the resulting snapshot back
//! to every connected device. Everything above this module (state_engine)
//! only ever sees JSON values, never sockets — this module is the only
//! place that knows the wire transport is WebSocket.

use crate::state_engine::StateEngine;
use futures_util::{SinkExt, StreamExt};
use std::sync::Arc;
use tokio::net::{TcpListener, TcpStream};
use tokio::sync::broadcast;
use tokio_tungstenite::accept_async;
use tokio_tungstenite::tungstenite::Message;

pub async fn run_server(state: Arc<StateEngine>, addr: &str) {
    let listener = match TcpListener::bind(addr).await {
        Ok(l) => l,
        Err(e) => {
            eprintln!("transport/ws: failed to bind {}: {}", addr, e);
            return;
        }
    };
    println!("transport/ws: listening on {}", addr);

    // Broadcasts every post-intent snapshot to all currently connected
    // devices; each connection subscribes its own receiver below.
    let (tx, _rx) = broadcast::channel::<String>(32);

    while let Ok((stream, _peer)) = listener.accept().await {
        let state = state.clone();
        let tx = tx.clone();
        let rx = tx.subscribe();
        tokio::spawn(async move {
            handle_connection(stream, state, tx, rx).await;
        });
    }
}

async fn handle_connection(
    stream: TcpStream,
    state: Arc<StateEngine>,
    tx: broadcast::Sender<String>,
    mut rx: broadcast::Receiver<String>,
) {
    let ws_stream = match accept_async(stream).await {
        Ok(s) => s,
        Err(e) => {
            eprintln!("transport/ws: handshake failed: {}", e);
            return;
        }
    };

    println!("transport/ws: device connected");
    let (mut sender, mut receiver) = ws_stream.split();

    // Push the current snapshot immediately so a freshly connected device
    // doesn't wait for the next state change (mirrors STATE_SYNC in
    // docs/API_SPEC.md §2).
    let snapshot = state.snapshot().to_string();
    if sender.send(Message::Text(snapshot)).await.is_err() {
        return;
    }

    loop {
        tokio::select! {
            incoming = receiver.next() => {
                match incoming {
                    Some(Ok(msg)) => {
                        if msg.is_text() {
                            let text = msg.to_text().unwrap_or_default();
                            handle_action(text, &state, &tx);
                        }
                    }
                    Some(Err(e)) => {
                        eprintln!("transport/ws: connection error: {}", e);
                        break;
                    }
                    None => break,
                }
            }
            broadcasted = rx.recv() => {
                match broadcasted {
                    Ok(text) => {
                        if sender.send(Message::Text(text)).await.is_err() {
                            break;
                        }
                    }
                    Err(_) => break,
                }
            }
        }
    }

    println!("transport/ws: device disconnected");
}

/// Parses an inbound `{ "intent": string, "value"?: any }` ACTION message
/// (the flat envelope mobile-runtime/src/renderer/VctRenderer.tsx sends —
/// see docs/SDK_SPEC.md §1) and broadcasts the resulting State Engine
/// snapshot to every connected device.
fn handle_action(text: &str, state: &Arc<StateEngine>, tx: &broadcast::Sender<String>) {
    let payload: serde_json::Value = match serde_json::from_str(text) {
        Ok(v) => v,
        Err(e) => {
            eprintln!("transport/ws: dropping unparseable message: {}", e);
            return;
        }
    };

    let intent = match payload.get("intent").and_then(|v| v.as_str()) {
        Some(i) => i,
        None => {
            eprintln!("transport/ws: message missing \"intent\" field, ignored");
            return;
        }
    };

    let value = payload.get("value").cloned();
    let updated = state.apply_intent(intent, value);
    let _ = tx.send(updated.to_string());
}
