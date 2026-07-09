//! Rust adapters standing in for real sandboxed `logic.ts` execution — see
//! `loader.rs`'s module doc comment for why these exist and what replacing
//! them with a real Companion Host (docs/ARCHITECTURE.md §4.1) requires.

use serde_json::{json, Value};

/// What a loaded Companion's business logic must provide: a flat JSON
/// object that `layout.json` `bind` paths resolve against (e.g.
/// `"state.trackName"` reads `state()["trackName"]`), and a way to apply
/// an Intent emitted from the compiled VCT (docs/SDK_SPEC.md §1-2).
pub trait CompanionLogic: Send {
    fn state(&self) -> Value;
    fn apply_intent(&mut self, intent: &str, value: Option<Value>);
}

const PLAYLIST: [(&str, &str); 3] = [
    ("Sidekick Theme", "Companion Platform"),
    ("Local Loopback", "The LAN Sessions"),
    ("Hot Reload", "No Emulator Needed"),
];

pub struct MediaRemoteLogic {
    is_playing: bool,
    volume: u8,
    track_index: usize,
}

impl MediaRemoteLogic {
    pub fn new() -> Self {
        Self {
            is_playing: false,
            volume: 50,
            track_index: 0,
        }
    }
}

impl CompanionLogic for MediaRemoteLogic {
    fn state(&self) -> Value {
        let (track_name, artist_name) = PLAYLIST[self.track_index];
        json!({
            "trackName": track_name,
            "artistName": artist_name,
            "isPlaying": self.is_playing,
            "volume": self.volume,
        })
    }

    fn apply_intent(&mut self, intent: &str, value: Option<Value>) {
        use enigo::{Enigo, Key, KeyboardControllable};
        let mut enigo = Enigo::new();

        match intent {
            "media.playPause" => {
                self.is_playing = !self.is_playing;
                enigo.key_click(Key::MediaPlayPause);
            }
            "media.next" => {
                self.track_index = (self.track_index + 1) % PLAYLIST.len();
                enigo.key_click(Key::MediaNextTrack);
            }
            "media.previous" => {
                self.track_index = (self.track_index + PLAYLIST.len() - 1) % PLAYLIST.len();
                enigo.key_click(Key::MediaPrevTrack);
            }
            "media.setVolume" => {
                if let Some(v) = value.and_then(|v| v.as_f64()) {
                    let new_volume = v.clamp(0.0, 100.0) as u8;
                    if new_volume > self.volume {
                        let ticks = (new_volume - self.volume) / 2;
                        for _ in 0..ticks {
                            enigo.key_click(Key::VolumeUp);
                        }
                    } else if new_volume < self.volume {
                        let ticks = (self.volume - new_volume) / 2;
                        for _ in 0..ticks {
                            enigo.key_click(Key::VolumeDown);
                        }
                    }
                    self.volume = new_volume;
                }
            }
            _ => eprintln!("media-remote logic: unknown intent \"{}\", ignored", intent),
        }
    }
}

pub struct ObsStreamDeckLogic {
    scenes: [&'static str; 3],
    current_scene: String,
    is_streaming: bool,
    is_recording: bool,
}

impl ObsStreamDeckLogic {
    pub fn new() -> Self {
        Self {
            scenes: ["Main", "Gaming", "Break"],
            current_scene: "Main".to_string(),
            is_streaming: false,
            is_recording: false,
        }
    }
}

impl CompanionLogic for ObsStreamDeckLogic {
    fn state(&self) -> Value {
        let scenes: Vec<Value> = self
            .scenes
            .iter()
            .map(|name| json!({ "name": name }))
            .collect();
        json!({
            "scenes": scenes,
            "currentScene": self.current_scene,
            "isStreaming": self.is_streaming,
            "isRecording": self.is_recording,
        })
    }

    fn apply_intent(&mut self, intent: &str, value: Option<Value>) {
        match intent {
            "obs.switchScene" => {
                if let Some(name) = value.and_then(|v| v.as_str().map(|s| s.to_string())) {
                    self.current_scene = name;
                }
            }
            "obs.toggleStream" => self.is_streaming = !self.is_streaming,
            "obs.toggleRecord" => self.is_recording = !self.is_recording,
            _ => eprintln!("obs-stream-deck logic: unknown intent \"{}\", ignored", intent),
        }
    }
}
