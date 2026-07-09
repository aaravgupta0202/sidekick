let zoom = 1.0;
let flash = false;

// This function receives the actions when you tap buttons on your phone
function apply_intent(intent, value) {
    if (intent === "camera.shutter") {
        // Simulates pressing 'Enter' (common hotkey for taking a photo in Windows Camera)
        Sidekick.pressSystemKey("Enter");
        
    } else if (intent === "camera.record") {
        // Simulates pressing 'R' (common hotkey for recording)
        Sidekick.pressSystemKey("R");
        
    } else if (intent === "camera.zoom") {
        zoom = value;
        // Zooming usually requires native camera SDKs, but we'll track the state!
        
    } else if (intent === "camera.flash") {
        flash = !flash;
    }
}

// This function continuously syncs the state back to the phone
function state() {
    return {
        zoom: zoom,
        flash: flash
    };
}
