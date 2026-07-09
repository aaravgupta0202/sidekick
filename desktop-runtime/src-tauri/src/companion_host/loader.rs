//! Companion discovery and (limited, MVP) instantiation.
//!
//! Real Companion loading means parsing a package folder and running its
//! `logic.ts` in a sandboxed JS engine (docs/ARCHITECTURE.md §4.1, §11) —
//! that sandbox doesn't exist yet. As a stand-in, this module matches a
//! discovered package's manifest `id` against a small hardcoded registry of
//! Rust `CompanionLogic` adapters (`logic.rs`) that simulate what that
//! Companion's business logic would do. Swapping this for real sandboxed
//! execution should not require changing `compiler.rs` or anything in
//! `transport`/`state_engine` above this module — only `instantiate_logic`
//! below.

use super::logic::{CompanionLogic, MediaRemoteLogic, ObsStreamDeckLogic};
use serde_json::{json, Value};
use std::fs;
use std::path::{Path, PathBuf};

pub struct CompanionPackage {
    pub dir: PathBuf,
    pub manifest: Value,
    pub layout: Value,
    /// Defaults to an empty object if `capabilities.json` is missing, which
    /// `capabilities::first_unmet_requirement` treats as "nothing required".
    pub capabilities: Value,
}

/// Scans `companions_dir` for subfolders that look like Companion packages
/// (a valid `manifest.json` + `layout.json`) and returns the ones that
/// parse successfully. Invalid or incomplete folders are skipped with a
/// warning rather than aborting discovery entirely.
pub fn discover(companions_dir: &Path) -> Vec<CompanionPackage> {
    let entries = match fs::read_dir(companions_dir) {
        Ok(e) => e,
        Err(e) => {
            eprintln!(
                "companion_host/loader: could not read companions dir {:?}: {}",
                companions_dir, e
            );
            return Vec::new();
        }
    };

    let mut packages = Vec::new();
    for entry in entries.flatten() {
        let dir = entry.path();
        if !dir.is_dir() {
            continue;
        }
        match load_package(&dir) {
            Ok(pkg) => packages.push(pkg),
            Err(e) => eprintln!("companion_host/loader: skipping {:?}: {}", dir, e),
        }
    }
    packages
}

fn load_package(dir: &Path) -> Result<CompanionPackage, String> {
    let manifest = read_json(&dir.join("manifest.json"))?;
    let layout = read_json(&dir.join("layout.json"))?;
    let capabilities = read_json(&dir.join("capabilities.json")).unwrap_or_else(|_| json!({}));
    Ok(CompanionPackage {
        dir: dir.to_path_buf(),
        manifest,
        layout,
        capabilities,
    })
}

fn read_json(path: &Path) -> Result<Value, String> {
    let text = fs::read_to_string(path).map_err(|e| format!("{:?}: {}", path, e))?;
    serde_json::from_str(&text).map_err(|e| format!("{:?}: {}", path, e))
}

pub fn instantiate_logic(companion_id: &str, dir: &Path) -> Option<Box<dyn CompanionLogic>> {
    let js_path = dir.join("logic.js");
    if let Ok(js_source) = fs::read_to_string(&js_path) {
        return Some(Box::new(crate::companion_host::js_logic::JsCompanionLogic::new(js_source)));
    }

    match companion_id {
        "com.sidekick.media-remote" => Some(Box::new(MediaRemoteLogic::new())),
        "com.sidekick.obs-stream-deck" => Some(Box::new(ObsStreamDeckLogic::new())),
        _ => None,
    }
}
