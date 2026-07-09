let isPlaying = false;
let trackIndex = 0;
let volume = 50;

const PLAYLIST = [
    { track: "Sidekick Theme", artist: "Companion Platform" },
    { track: "Local Loopback", artist: "The LAN Sessions" },
    { track: "Hot Reload", artist: "No Emulator Needed" }
];

function apply_intent(intent, value) {
    if (intent === "media.playPause") {
        isPlaying = !isPlaying;
        Sidekick.pressSystemKey("MediaPlayPause");
    } else if (intent === "media.next") {
        trackIndex = (trackIndex + 1) % PLAYLIST.length;
        Sidekick.pressSystemKey("MediaNextTrack");
    } else if (intent === "media.previous") {
        trackIndex = (trackIndex + PLAYLIST.length - 1) % PLAYLIST.length;
        Sidekick.pressSystemKey("MediaPrevTrack");
    } else if (intent === "media.setVolume") {
        if (typeof value === "number") {
            let newVolume = Math.min(Math.max(value, 0), 100);
            if (newVolume > volume) {
                let ticks = Math.floor((newVolume - volume) / 2);
                for (let i = 0; i < ticks; i++) {
                    Sidekick.pressSystemKey("VolumeUp");
                }
            } else if (newVolume < volume) {
                let ticks = Math.floor((volume - newVolume) / 2);
                for (let i = 0; i < ticks; i++) {
                    Sidekick.pressSystemKey("VolumeDown");
                }
            }
            volume = newVolume;
        }
    }
}

function state() {
    let current = PLAYLIST[trackIndex];
    return {
        trackName: current.track,
        artistName: current.artist,
        isPlaying: isPlaying,
        volume: volume
    };
}
