// Standalone test double for the real Rust WS server
// (src-tauri/src/transport/ws/mod.rs), for exercising mobile-runtime
// without a compiled desktop-runtime binary. Keep the wire format here in
// sync with the real one: `{ type: "full_sync"|"patch", state|patches,
// version }` outbound, `{ intent, value? }` inbound (see docs/API_SPEC.md).
const { WebSocketServer } = require('ws');

const wss = new WebSocketServer({ port: 51337 });

// Simulating some backend state
let isMuted = false;
let mediaProgress = 0;

function generateInitialVCT() {
    return {
        id: "root",
        type: "View",
        props: { style: { width: '100%', padding: 10 } },
        children: [
            // MEDIA REMOTE
            {
                id: "media_card",
                type: "SidekickCard",
                children: [
                    {
                        id: "media_header",
                        type: "SidekickHeader",
                        props: { title: "Media Remote", subtitle: "Now Playing: Synthwave Mix" }
                    },
                    {
                        id: "media_progress",
                        type: "SidekickProgressBar",
                        props: { progress: mediaProgress }
                    },
                    {
                        id: "media_controls",
                        type: "View",
                        props: { style: { flexDirection: 'row', justifyContent: 'space-around', marginVertical: 10 } },
                        children: [
                            { id: "prev_btn", type: "Button", props: { title: "⏮", onPressIntent: { intent: "media.previous" } } },
                            { id: "play_btn", type: "Button", props: { title: "▶", onPressIntent: { intent: "media.playPause" } } },
                            { id: "next_btn", type: "Button", props: { title: "⏭", onPressIntent: { intent: "media.next" } } },
                        ]
                    }
                ]
            },
            // STREAM DECK
            {
                id: "stream_card",
                type: "SidekickCard",
                children: [
                    {
                        id: "stream_header",
                        type: "SidekickHeader",
                        props: { title: "OBS Stream Deck" }
                    },
                    {
                        id: "stream_switches",
                        type: "View",
                        props: { style: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 15 } },
                        children: [
                            { id: "mute_label", type: "SidekickLabel", props: { text: "Mute Microphone", style: { color: 'white', fontSize: 16 } } },
                            {
                                id: "mute_switch",
                                type: "Switch",
                                props: {
                                    value: isMuted,
                                    onChangeIntent: { intent: "obs.toggleMute" }
                                }
                            }
                        ]
                    },
                    {
                        id: "stream_grid",
                        type: "SidekickGrid",
                        props: { columns: 3 },
                        children: [
                            { id: "scene1", type: "Button", props: { title: "🎮 Game", color: "#89b4fa", onPressIntent: { intent: "obs.switchScene", value: "Game" } } },
                            { id: "scene2", type: "Button", props: { title: "🗣 Just Chat", color: "#f38ba8", onPressIntent: { intent: "obs.switchScene", value: "Chat" } } },
                            { id: "scene3", type: "Button", props: { title: "⏸ BRB", color: "#a6e3a1", onPressIntent: { intent: "obs.switchScene", value: "BRB" } } },
                        ]
                    }
                ]
            }
        ]
    };
}

console.log("Mock Sidekick Server running on ws://0.0.0.0:51337");

wss.on('connection', function connection(ws) {
    console.log("Client connected! Sending full_sync...");
    
    // Send initial VCT state
    ws.send(JSON.stringify({
        type: 'full_sync',
        version: 1,
        state: generateInitialVCT()
    }));

    // Start a simulated progress bar ticker
    let version = 2;
    const ticker = setInterval(() => {
        mediaProgress = (mediaProgress + 5) % 100;
        if (ws.readyState === ws.OPEN) {
            ws.send(JSON.stringify({
                type: 'patch',
                version: version++,
                patches: [{ op: 'replace', path: 'children/0/children/1/props/progress', value: mediaProgress }]
            }));
        }
    }, 1000);

    ws.on('message', function message(data) {
        const intent = JSON.parse(data.toString());
        console.log('Received Intent:', intent);

        if (intent.intent === 'obs.toggleMute') {
            isMuted = intent.value;
            console.log(`Mic muted: ${isMuted}`);
            
            // Patch the UI to reflect the new switch state
            ws.send(JSON.stringify({
                type: 'patch',
                version: version++,
                patches: [{ op: 'replace', path: 'children/1/children/1/children/1/props/value', value: isMuted }]
            }));
        }
    });
    
    ws.on('close', () => {
        clearInterval(ticker);
        console.log('Client disconnected');
    });
});
