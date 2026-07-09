use crate::companion_host::logic::CompanionLogic;
use boa_engine::{
    object::ObjectInitializer, property::Attribute, js_string, Context, JsResult, JsValue,
    NativeFunction, Source,
};
use serde_json::Value;
use std::sync::mpsc::{channel, Sender};
use std::thread;

pub enum JsCommand {
    ApplyIntent(String, Option<Value>),
    GetState(Sender<Value>),
}

pub struct JsCompanionLogic {
    tx: Sender<JsCommand>,
}

fn js_to_serde(val: &JsValue, context: &mut Context) -> Value {
    if val.is_null() || val.is_undefined() {
        Value::Null
    } else if val.is_boolean() {
        Value::Bool(val.as_boolean().unwrap())
    } else if let Some(n) = val.as_number() {
        if let Some(num) = serde_json::Number::from_f64(n) {
            Value::Number(num)
        } else {
            Value::Null
        }
    } else if let Some(s) = val.as_string() {
        Value::String(s.to_std_string_escaped())
    } else if let Some(obj) = val.as_object() {
        let mut map = serde_json::Map::new();
        if let Ok(keys) = obj.own_property_keys(context) {
            for key in keys {
                let k = match &key {
                    boa_engine::property::PropertyKey::String(s) => s.to_std_string_escaped(),
                    boa_engine::property::PropertyKey::Index(i) => i.get().to_string(),
                    _ => continue,
                };
                if let Ok(prop_val) = obj.get(key, context) {
                    map.insert(k, js_to_serde(&prop_val, context));
                }
            }
        }
        Value::Object(map)
    } else {
        Value::Null
    }
}

fn serde_to_js(val: &Value, _context: &mut Context) -> JsValue {
    match val {
        Value::Null => JsValue::null(),
        Value::Bool(b) => JsValue::from(*b),
        Value::Number(n) => {
            if let Some(f) = n.as_f64() {
                JsValue::from(f)
            } else {
                JsValue::from(0.0)
            }
        }
        Value::String(s) => JsValue::from(js_string!(s.as_str())),
        Value::Array(_) | Value::Object(_) => {
            JsValue::undefined()
        }
    }
}

fn press_system_key(_: &JsValue, args: &[JsValue], _context: &mut Context) -> JsResult<JsValue> {
    use enigo::{Enigo, Key, KeyboardControllable};
    if let Some(key_val) = args.get(0) {
        if let Some(key_str) = key_val.as_string() {
            let key_name = key_str.to_std_string_escaped();
            let mut enigo = Enigo::new();
            match key_name.as_str() {
                "MediaPlayPause" => enigo.key_click(Key::MediaPlayPause),
                "MediaNextTrack" => enigo.key_click(Key::MediaNextTrack),
                "MediaPrevTrack" => enigo.key_click(Key::MediaPrevTrack),
                "VolumeUp" => enigo.key_click(Key::VolumeUp),
                "VolumeDown" => enigo.key_click(Key::VolumeDown),
                "Enter" | "Return" => enigo.key_click(Key::Return),
                "Space" => enigo.key_click(Key::Space),
                "Escape" => enigo.key_click(Key::Escape),
                "Backspace" => enigo.key_click(Key::Backspace),
                "Tab" => enigo.key_click(Key::Tab),
                s if s.chars().count() == 1 => {
                    // Match a single character layout key (e.g., "R", "a")
                    let c = s.chars().next().unwrap();
                    enigo.key_click(Key::Layout(c));
                }
                _ => eprintln!("Unknown system key: {}", key_name),
            }
        }
    }
    Ok(JsValue::undefined())
}

impl JsCompanionLogic {
    pub fn new(js_source: String) -> Self {
        let (tx, rx) = channel::<JsCommand>();

        thread::spawn(move || {
            let mut context = Context::default();

            let sidekick = ObjectInitializer::new(&mut context)
                .function(NativeFunction::from_fn_ptr(press_system_key), js_string!("pressSystemKey"), 1)
                .build();
            
            let _ = context.register_global_property(js_string!("Sidekick"), sidekick, Attribute::all());

            match context.eval(Source::from_bytes(&js_source)) {
                Ok(_) => (),
                Err(e) => eprintln!("JS Error compiling companion logic: {:?}", e),
            }

            for cmd in rx {
                match cmd {
                    JsCommand::ApplyIntent(intent, value) => {
                        let intent_js = JsValue::from(js_string!(intent.as_str()));
                        let value_js = match value {
                            Some(v) => serde_to_js(&v, &mut context),
                            None => JsValue::undefined(),
                        };
                        
                        if let Ok(global) = context.global_object().clone().get(js_string!("apply_intent"), &mut context) {
                            if let Some(obj) = global.as_object() {
                                if obj.is_callable() {
                                    let _ = obj.call(&JsValue::undefined(), &[intent_js, value_js], &mut context);
                                }
                            }
                        }
                    }
                    JsCommand::GetState(reply) => {
                        let mut state_val = Value::Null;
                        if let Ok(global) = context.global_object().clone().get(js_string!("state"), &mut context) {
                            if let Some(obj) = global.as_object() {
                                if obj.is_callable() {
                                    if let Ok(res) = obj.call(&JsValue::undefined(), &[], &mut context) {
                                        state_val = js_to_serde(&res, &mut context);
                                    }
                                }
                            }
                        }
                        let _ = reply.send(state_val);
                    }
                }
            }
        });

        Self { tx }
    }
}

impl CompanionLogic for JsCompanionLogic {
    fn state(&self) -> Value {
        let (tx, rx) = channel();
        if self.tx.send(JsCommand::GetState(tx)).is_ok() {
            rx.recv().unwrap_or(Value::Null)
        } else {
            Value::Null
        }
    }

    fn apply_intent(&mut self, intent: &str, value: Option<Value>) {
        let _ = self.tx.send(JsCommand::ApplyIntent(intent.to_string(), value));
    }
}
