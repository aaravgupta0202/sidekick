//! Permission Broker — see docs/ARCHITECTURE.md §4.2.
//!
//! MVP implementation: every Intent is auto-granted and logged rather than
//! gated behind a user approval UI — there is no permission prompt UI yet
//! (see docs/ROADMAP.md, Beta phase). This is still a real chokepoint every
//! Intent dispatch passes through (state_engine calls `check` before
//! `CompanionLogic::apply_intent` runs), so swapping in real per-Companion
//! grant/deny/revoke state later only touches this file — nothing above or
//! below it needs to change.

pub fn check(companion_id: &str, intent: &str) -> bool {
    println!(
        "permission_broker: auto-granting \"{}\" for companion \"{}\" (no grant UI yet)",
        intent, companion_id
    );
    true
}
