//! Generic layout.json -> Virtual Companion Tree compiler
//! (docs/ARCHITECTURE.md §13, §18.2). Replaces hand-writing a VCT per
//! Companion: walks the abstract component tree from `layout.json`
//! (Card/Label/Grid/Button/Toggle/Slider/ProgressBar/List — the vocabulary
//! in docs/SDK_SPEC.md §7), resolves `props.bind` paths against a
//! Companion's live state object, and maps each abstract node to a
//! concrete node in the shape mobile-runtime's VctRenderer/ComponentRegistry
//! actually understand: `{id, type, props, children}`.
//!
//! Not every abstract component has a concrete implementation yet (no
//! Chart/Terminal/Joystick/Touchpad/Keyboard/TextField/ColorPicker/Modal/
//! Tabs/CameraView/QRScanner/CustomCanvas/Notification/Image in
//! mobile-runtime/src/renderer/ComponentRegistry.tsx). Unmapped types
//! render as a visible placeholder rather than silently dropping content or
//! panicking, so a Companion author sees what's missing instead of a blank
//! screen.

use serde_json::{json, Value};

pub fn compile_layout(layout: &Value, state: &Value) -> Value {
    let mut counter: u64 = 0;
    compile_node(layout, state, &mut counter)
}

fn next_id(counter: &mut u64, hint: &str) -> String {
    *counter += 1;
    format!("{}-{}", hint, counter)
}

fn compile_node(node: &Value, state: &Value, counter: &mut u64) -> Value {
    let abstract_type = node.get("type").and_then(|v| v.as_str()).unwrap_or("Unknown");
    let empty_props = json!({});
    let props = node.get("props").unwrap_or(&empty_props);
    let empty_children: Vec<Value> = Vec::new();
    let children = node
        .get("children")
        .and_then(|v| v.as_array())
        .unwrap_or(&empty_children);

    match abstract_type {
        "Card" => compile_card(props, children, state, counter),
        "Label" => compile_label(props, state, counter),
        "Grid" => compile_grid(props, children, state, counter),
        "Button" => compile_button(props, counter),
        "Toggle" => compile_toggle(props, state, counter),
        "Slider" => compile_slider(props, state, counter),
        "ProgressBar" => compile_progress_bar(props, state, counter),
        "List" => compile_list(props, children, state, counter),
        other => compile_fallback(other, counter),
    }
}

/// Resolves a `"state.foo.bar"` bind path against the Companion's flat
/// state object (see companion_host/logic.rs's `CompanionLogic::state`).
fn resolve_bind(bind_path: &str, state: &Value) -> Option<Value> {
    let path = bind_path.strip_prefix("state.").unwrap_or(bind_path);
    let mut current = state;
    for segment in path.split('.') {
        current = current.get(segment)?;
    }
    Some(current.clone())
}

fn compile_card(props: &Value, children: &[Value], state: &Value, counter: &mut u64) -> Value {
    let id = next_id(counter, "card");
    let mut compiled_children: Vec<Value> = Vec::new();

    if let Some(title) = props.get("title") {
        let header_id = next_id(counter, "card-title");
        compiled_children.push(json!({
            "id": header_id,
            "type": "SidekickHeader",
            "props": { "title": title }
        }));
    }
    for child in children {
        compiled_children.push(compile_node(child, state, counter));
    }

    let out_props = if let Value::Object(map) = props {
        map.clone()
    } else {
        serde_json::Map::new()
    };

    json!({ "id": id, "type": "SidekickCard", "props": out_props, "children": compiled_children })
}

fn compile_label(props: &Value, state: &Value, counter: &mut u64) -> Value {
    let id = next_id(counter, "label");
    let text = if let Some(bind) = props.get("bind").and_then(|v| v.as_str()) {
        resolve_bind(bind, state).unwrap_or(Value::String(String::new()))
    } else if let Some(text) = props.get("text").or_else(|| props.get("label")) {
        text.clone()
    } else {
        Value::String(String::new())
    };
    
    let mut out_props = if let Value::Object(map) = props {
        map.clone()
    } else {
        serde_json::Map::new()
    };
    out_props.insert("text".to_string(), text);
    
    json!({ "id": id, "type": "SidekickLabel", "props": out_props })
}

fn compile_grid(props: &Value, children: &[Value], state: &Value, counter: &mut u64) -> Value {
    let id = next_id(counter, "grid");
    let columns = props.get("columns").cloned().unwrap_or(json!(2));
    let compiled_children: Vec<Value> = children
        .iter()
        .map(|c| compile_node(c, state, counter))
        .collect();
    let mut out_props = if let Value::Object(map) = props {
        map.clone()
    } else {
        serde_json::Map::new()
    };
    out_props.insert("columns".to_string(), columns);

    json!({
        "id": id,
        "type": "SidekickGrid",
        "props": out_props,
        "children": compiled_children
    })
}

/// Flattens `props.onPress` (`{ intent, value? }`) into the
/// `onPressIntent` convention mobile-runtime/src/renderer/VctRenderer.tsx
/// reads.
fn compile_button(props: &Value, counter: &mut u64) -> Value {
    let id = next_id(counter, "btn");
    let label = props
        .get("label")
        .cloned()
        .unwrap_or(Value::String(String::new()));
    
    let mut out_props = if let Value::Object(map) = props {
        map.clone()
    } else {
        serde_json::Map::new()
    };
    out_props.insert("title".to_string(), label);

    if let Some(on_press) = props.get("onPress") {
        let mut intent_payload = json!({});
        if let Some(intent) = on_press.get("intent") {
            intent_payload["intent"] = intent.clone();
        }
        if let Some(value) = on_press.get("value") {
            intent_payload["value"] = value.clone();
        }
        out_props.insert("onPressIntent".to_string(), intent_payload);
    }

    json!({ "id": id, "type": "Button", "props": out_props })
}

/// Compiles to a labeled row: SidekickLabel + Switch. RN's `Switch` has no
/// label of its own, so the abstract `props.label` needs a sibling node —
/// the mobile Renderer auto-appends the live toggle value to
/// `onChangeIntent` on interaction (see VctRenderer.tsx's `onValueChange`
/// handling), so no value needs to be pre-computed here.
fn compile_toggle(props: &Value, state: &Value, counter: &mut u64) -> Value {
    let id = next_id(counter, "toggle");
    let value = props
        .get("bind")
        .and_then(|v| v.as_str())
        .and_then(|b| resolve_bind(b, state))
        .unwrap_or(json!(false));
    let label_text = props.get("label").cloned().unwrap_or(json!(""));

    let mut switch_props = json!({ "value": value });
    if let Some(intent) = props.get("onChange").and_then(|v| v.get("intent")) {
        switch_props["onChangeIntent"] = json!({ "intent": intent.clone() });
    }

    let label_id = next_id(counter, "toggle-label");
    let switch_id = next_id(counter, "toggle-switch");

    let mut wrapper_props = if let Value::Object(map) = props {
        map.clone()
    } else {
        serde_json::Map::new()
    };
    wrapper_props.insert("style".to_string(), json!({
        "flexDirection": "row",
        "alignItems": "center",
        "justifyContent": "space-between",
        "width": "100%",
        "marginVertical": 8
    }));

    json!({
        "id": id,
        "type": "View",
        "props": wrapper_props,
        "children": [
            { "id": label_id, "type": "SidekickLabel", "props": { "text": label_text } },
            { "id": switch_id, "type": "Switch", "props": switch_props }
        ]
    })
}

/// No slider component exists in the mobile Component Registry yet (no
/// `@react-native-community/slider` dependency). Compiles to a progress
/// bar plus a -/+ button pair with the target value pre-computed here,
/// since Button (unlike Switch/Toggle) doesn't get a live value injected
/// by the renderer on press.
fn compile_slider(props: &Value, state: &Value, counter: &mut u64) -> Value {
    let id = next_id(counter, "slider");
    let current = props
        .get("bind")
        .and_then(|v| v.as_str())
        .and_then(|b| resolve_bind(b, state))
        .and_then(|v| v.as_f64())
        .unwrap_or(0.0);
    let step = props.get("step").and_then(|v| v.as_f64()).unwrap_or(10.0);
    let min = props.get("min").and_then(|v| v.as_f64()).unwrap_or(0.0);
    let max = props.get("max").and_then(|v| v.as_f64()).unwrap_or(100.0);
    let down_value = (current - step).max(min);
    let up_value = (current + step).min(max);
    let intent = props
        .get("onChange")
        .and_then(|v| v.get("intent"))
        .cloned()
        .unwrap_or(Value::Null);

    let bar_id = next_id(counter, "slider-bar");
    let controls_id = next_id(counter, "slider-controls");
    let down_id = next_id(counter, "slider-down");
    let up_id = next_id(counter, "slider-up");

    let mut wrapper_props = if let Value::Object(map) = props {
        map.clone()
    } else {
        serde_json::Map::new()
    };
    wrapper_props.insert("style".to_string(), json!({ "width": "100%" }));

    json!({
        "id": id,
        "type": "View",
        "props": wrapper_props,
        "children": [
            { "id": bar_id, "type": "SidekickProgressBar", "props": { "progress": current } },
            {
                "id": controls_id,
                "type": "SidekickGrid",
                "props": { "columns": 2 },
                "children": [
                    {
                        "id": down_id,
                        "type": "Button",
                        "props": { "title": "-", "onPressIntent": { "intent": intent, "value": down_value } }
                    },
                    {
                        "id": up_id,
                        "type": "Button",
                        "props": { "title": "+", "onPressIntent": { "intent": intent, "value": up_value } }
                    }
                ]
            }
        ]
    })
}

fn compile_progress_bar(props: &Value, state: &Value, counter: &mut u64) -> Value {
    let id = next_id(counter, "progress");
    let value = props
        .get("bind")
        .and_then(|v| v.as_str())
        .and_then(|b| resolve_bind(b, state))
        .unwrap_or(json!(0));
    json!({ "id": id, "type": "SidekickProgressBar", "props": { "progress": value } })
}

/// Iterates `props.bind` (must resolve to an array) against the single
/// child as a template, substituting `"{item.key}"` string placeholders
/// (see `substitute_item`) before compiling each instance. Falls back to
/// compiling literal children normally if there's no array bind.
fn compile_list(props: &Value, children: &[Value], state: &Value, counter: &mut u64) -> Value {
    let id = next_id(counter, "list");
    let bound_items = props
        .get("bind")
        .and_then(|v| v.as_str())
        .and_then(|bind| resolve_bind(bind, state))
        .and_then(|v| v.as_array().cloned());

    let compiled_children: Vec<Value> = match bound_items {
        Some(items) => {
            let template = children.get(0).cloned().unwrap_or(json!({
                "type": "Label",
                "props": { "text": "(empty list)" }
            }));
            items
                .iter()
                .map(|item| {
                    let substituted = substitute_item(&template, item);
                    compile_node(&substituted, state, counter)
                })
                .collect()
        }
        None => children
            .iter()
            .map(|c| compile_node(c, state, counter))
            .collect(),
    };

    json!({
        "id": id,
        "type": "View",
        "props": { "style": { "width": "100%" } },
        "children": compiled_children
    })
}

/// Recursively clones `node`, replacing any string value exactly matching
/// `"{item.key}"` with `item.get(key)`. Only whole-string placeholders are
/// supported (not partial-string interpolation), to keep this simple.
fn substitute_item(node: &Value, item: &Value) -> Value {
    match node {
        Value::String(s) => {
            if let Some(key) = s.strip_prefix("{item.").and_then(|rest| rest.strip_suffix('}')) {
                item.get(key).cloned().unwrap_or_else(|| Value::String(s.clone()))
            } else {
                Value::String(s.clone())
            }
        }
        Value::Object(map) => {
            let mut new_map = serde_json::Map::new();
            for (k, v) in map {
                new_map.insert(k.clone(), substitute_item(v, item));
            }
            Value::Object(new_map)
        }
        Value::Array(arr) => Value::Array(arr.iter().map(|v| substitute_item(v, item)).collect()),
        other => other.clone(),
    }
}

fn compile_fallback(kind: &str, counter: &mut u64) -> Value {
    let id = next_id(counter, "unsupported");
    eprintln!(
        "companion_host/compiler: no VCT mapping for component type \"{}\" yet, rendering placeholder",
        kind
    );
    json!({
        "id": id,
        "type": "SidekickLabel",
        "props": { "text": format!("[Unsupported: {}]", kind) }
    })
}
