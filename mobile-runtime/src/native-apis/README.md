# Native API bridges

Camera, microphone, flashlight, gyroscope, accelerometer, GPS, biometrics, vibration, NFC (future). These surface back to the desktop runtime as Mobile Capabilities (`docs/ARCHITECTURE.md` §6) rather than being called directly by Companion logic — Companions query `isAvailable("mobile", <id>)` and, where an action is needed (e.g. haptics), emit an Intent (`docs/SDK_SPEC.md` §1) that the desktop IPC layer routes back down to the specific device.
