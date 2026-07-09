//! State Engine (desktop side, authoritative) — see docs/ARCHITECTURE.md §5
//! and docs/API_SPEC.md §3.
//!
//! MVP implementation note (see docs/ROADMAP.md "MVP" phase, and
//! docs/ARCHITECTURE.md §18): on startup this discovers Companion packages,
//! loads every one that has both a satisfied `capabilities.json` (checked
//! via `crate::capabilities`) and a matching `CompanionLogic` adapter
//! (`companion_host::loader::instantiate_logic`), and rebuilds the full
//! Virtual Companion Tree (via `companion_host::compiler`) on every change
//! rather than diffing/patching — every update is sent as `full_sync`,
//! never `STATE_PATCH`. There's no real app-detection/trigger matching yet
//! (see `app_detector/`), so switching which loaded Companion is active is
//! manual only, via a `system.selectCompanion` Intent carrying the target
//! Companion's id — this is the `"manual"` trigger type from
//! docs/PACKAGE_FORMAT.md's trigger vocabulary, not a placeholder. Patch
//! generation, rollback, replay, and per-session versioning are still
//! Beta-phase work, as is a real permission-grant UI (see
//! `crate::permission_broker`, which currently auto-grants every Intent).

use crate::capabilities;
use crate::companion_host::{compiler, loader, CompanionLogic};
use crate::permission_broker;
use serde_json::{json, Value};
use std::path::Path;
use std::sync::{Arc, Mutex};

const SELECT_COMPANION_INTENT: &str = "system.selectCompanion";

struct LoadedCompanion {
    id: String,
    name: String,
    layout: Value,
    logic: Box<dyn CompanionLogic>,
}

struct Inner {
    loaded: Vec<LoadedCompanion>,
    active_index: usize,
    version: u64,
}

pub struct StateEngine {
    inner: Mutex<Inner>,
}

impl StateEngine {
    /// Discovers Companion packages in `companions_dir` and loads every one
    /// whose required capabilities are satisfied and which has a matching
    /// built-in `CompanionLogic` adapter. The first successfully loaded
    /// Companion becomes active by default.
    pub fn new(companions_dir: &Path) -> Arc<Self> {
        let packages = loader::discover(companions_dir);
        println!(
            "state_engine: discovered {} companion package(s) in {:?}",
            packages.len(),
            companions_dir
        );

        let mut loaded = Vec::new();
        for package in packages {
            let manifest_id = match package.manifest.get("id").and_then(|v| v.as_str()) {
                Some(id) => id.to_string(),
                None => {
                    eprintln!("state_engine: skipping {:?}, manifest has no \"id\"", package.dir);
                    continue;
                }
            };

            if let Some((cap_type, cap_id)) = capabilities::first_unmet_requirement(&package.capabilities) {
                println!(
                    "state_engine: skipping \"{}\", missing required capability {}:{}",
                    manifest_id, cap_type, cap_id
                );
                continue;
            }

            let logic = match loader::instantiate_logic(&manifest_id, &package.dir) {
                Some(l) => l,
                None => {
                    println!(
                        "state_engine: skipping \"{}\", no built-in logic adapter yet",
                        manifest_id
                    );
                    continue;
                }
            };

            let name = package
                .manifest
                .get("name")
                .and_then(|v| v.as_str())
                .unwrap_or(&manifest_id)
                .to_string();

            println!("state_engine: loaded companion \"{}\"", manifest_id);
            loaded.push(LoadedCompanion {
                id: manifest_id,
                name,
                layout: package.layout,
                logic,
            });
        }

        if loaded.is_empty() {
            eprintln!(
                "state_engine: no companion could be loaded (missing capability or logic adapter); nothing will render"
            );
        }

        Arc::new(Self {
            inner: Mutex::new(Inner {
                loaded,
                active_index: 0,
                version: 0,
            }),
        })
    }

    /// Full snapshot in the wire format mobile-runtime's StateStore expects
    /// (see mobile-runtime/src/state_engine/StateStore.ts: `StateMessage`).
    pub fn snapshot(&self) -> Value {
        let inner = self.inner.lock().unwrap();
        Self::build_message(&inner)
    }

    /// Applies an Intent emitted from the compiled VCT (see
    /// docs/SDK_SPEC.md §1-2), or switches the active Companion if the
    /// Intent is `system.selectCompanion`, and returns the resulting
    /// snapshot to broadcast to all connected devices.
    pub fn apply_intent(&self, intent: &str, value: Option<Value>) -> Value {
        let mut inner = self.inner.lock().unwrap();

        if intent == SELECT_COMPANION_INTENT {
            match value.as_ref().and_then(|v| v.as_str()) {
                Some(target_id) => match inner.loaded.iter().position(|c| c.id == target_id) {
                    Some(index) => {
                        inner.active_index = index;
                        println!("state_engine: switched active companion to \"{}\"", target_id);
                    }
                    None => eprintln!(
                        "state_engine: system.selectCompanion requested unknown id \"{}\"",
                        target_id
                    ),
                },
                None => eprintln!("state_engine: system.selectCompanion sent with no string value"),
            }
        } else {
            let active_index = inner.active_index;
            if let Some(active) = inner.loaded.get_mut(active_index) {
                if permission_broker::check(&active.id, intent) {
                    active.logic.apply_intent(intent, value);
                }
            } else {
                eprintln!(
                    "state_engine: intent \"{}\" received with no active companion, ignored",
                    intent
                );
            }
        }

        inner.version += 1;
        Self::build_message(&inner)
    }

    fn build_message(inner: &Inner) -> Value {
        let active = inner.loaded.get(inner.active_index);

        let vct = match active {
            Some(active) => compiler::compile_layout(&active.layout, &active.logic.state()),
            None => json!({
                "id": "root",
                "type": "SidekickLabel",
                "props": { "text": "No Companion loaded" }
            }),
        };

        let companions: Vec<Value> = inner
            .loaded
            .iter()
            .map(|c| json!({ "id": c.id, "name": c.name }))
            .collect();

        json!({
            "type": "full_sync",
            "state": vct,
            "version": inner.version,
            "companions": companions,
            "activeId": active.map(|a| a.id.clone()),
        })
    }
}
