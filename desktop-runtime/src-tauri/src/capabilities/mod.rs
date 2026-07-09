//! Capability System — see docs/ARCHITECTURE.md §6.
//!
//! MVP implementation: a hardcoded table standing in for real detector
//! plugins (is OBS actually running? does the paired phone actually have a
//! flashlight?). Real detection means process/window enumeration on the
//! desktop side (app_detector-adjacent work that hasn't started — see
//! docs/ARCHITECTURE.md §18) and a real device-info bridge on the mobile
//! side. This only proves the gating shape: Companions with an unmet
//! required capability don't load (see companion_host's use of
//! `first_unmet_requirement` in state_engine).

use serde_json::Value;

pub fn is_available(cap_type: &str, cap_id: &str) -> bool {
    match (cap_type, cap_id) {
        ("desktop", "spotify") => true,
        ("desktop", "obs") => true,
        ("mobile", "haptics") => true,
        ("mobile", "flashlight") => true,
        _ => false,
    }
}

/// Checks every entry in a Companion's parsed `capabilities.json` `required`
/// array against `is_available`. Returns the first unmet requirement, if
/// any, or `None` if all are satisfied (including when there's no
/// `required` array at all — nothing required means nothing unmet).
pub fn first_unmet_requirement(capabilities: &Value) -> Option<(String, String)> {
    let required = capabilities.get("required").and_then(|v| v.as_array())?;
    for req in required {
        let cap_type = req.get("type").and_then(|v| v.as_str());
        let cap_id = req.get("id").and_then(|v| v.as_str());
        if let (Some(cap_type), Some(cap_id)) = (cap_type, cap_id) {
            if !is_available(cap_type, cap_id) {
                return Some((cap_type.to_string(), cap_id.to_string()));
            }
        }
    }
    None
}
