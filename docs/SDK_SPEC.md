# Companion SDK Specification

The SDK is the typed surface Companion authors write against, whether by hand (`logic.ts`) or through Companion Studio (which compiles to the same surface — see [ARCHITECTURE.md §12](ARCHITECTURE.md#12-companion-studio-compiles-doesnt-hand-edit-runtime-files)). Package layout: [`companion-sdk/`](../companion-sdk/).

## 1. Design rule: Intents, not direct APIs

Companion logic never calls an OS API directly. It emits an **Intent**:

```ts
import { request } from "@sidekick/sdk";

await request("media.playPause", {});
await request("move_pointer", { dx: 10, dy: 0 });
```

`request()` sends the Intent across the IPC boundary ([ARCHITECTURE.md §10](ARCHITECTURE.md#10-ipc-layer)) to the Runtime, which runs it through, in order:

1. **Capability check** — is this Intent's underlying integration/hardware even present?
2. **Permission Broker** — has the user granted the permission this Intent maps to?
3. **Intent Translator** — maps the Intent name to the concrete per-OS implementation and executes it.

This is the only path out of the sandbox (see [ARCHITECTURE.md §4](ARCHITECTURE.md#4-security-model)). There is no escape-hatch "raw API" mode.

## 2. Intent Catalog

Intents are grouped by the permission family they require (matches `permissions.json` ids in [PACKAGE_FORMAT.md](PACKAGE_FORMAT.md)).

| Permission family | Example Intents |
|---|---|
| `keyboard.control` | `keyboard.type`, `keyboard.hotkey` |
| `mouse.control` | `move_pointer`, `mouse.click`, `mouse.scroll` |
| `clipboard.read` / `clipboard.write` | `clipboard.read`, `clipboard.write` |
| `notifications.show` | `notify.toast` |
| `shell.execute` | `shell.run` *(highest-risk family — always a scary/red permission prompt)* |
| `files.read` / `files.write` | `files.read`, `files.write` |
| `media.control` | `media.playPause`, `media.next`, `media.previous`, `media.setVolume` |
| `window.info` | `window.getActive`, `window.list` |
| `system.info` | `system.getBatteryLevel`, `system.getMonitors` |
| `network.access` | `network.request` |
| `mobile.haptics` | `haptics.vibrate` |
| `mobile.camera` | `camera.capture` |
| `mobile.flashlight` | `flashlight.toggle` *(no-ops gracefully if the `flashlight` Capability is absent)* |

This table grows per integration Companion (e.g., an OBS Companion adds `obs.switchScene`, `obs.toggleStream` under a `obs.control` permission family, implemented by the OBS Capability's own Intent set). New Intent families are how third-party desktop-app integrations extend the SDK without touching the core runtime.

### `system.*` — runtime control, not Companion logic

One Intent doesn't belong to any Companion and isn't permission-gated the way the table above is: **`system.selectCompanion`** (`value`: the target Companion's manifest `id`) switches which loaded Companion is currently active. It's how the mobile Companion switcher works today in the absence of real app-detection triggers (see [ARCHITECTURE.md §7](ARCHITECTURE.md#7-trigger-system-app-detection) and §18) — functionally, it's the `"manual"` trigger type from [PACKAGE_FORMAT.md](PACKAGE_FORMAT.md#triggersjson) initiated from the phone instead of the desktop. The State Engine handles it directly rather than routing it to any Companion's `apply_intent`.

## 3. Capabilities

```ts
import { isAvailable } from "@sidekick/sdk";

if (isAvailable("mobile", "flashlight")) {
  // render the flash toggle
}
```

Declared in `capabilities.json` as `required`/`optional` (see [PACKAGE_FORMAT.md](PACKAGE_FORMAT.md#capabilitiesjson)). Required capabilities are checked by the Runtime before install/activation is offered; optional ones are queryable at runtime for graceful degradation. Full model in [ARCHITECTURE.md §6](ARCHITECTURE.md#6-capability-system-vs-permission-system).

## 4. Lifecycle Hooks

```ts
export default {
  onInstall() {},
  onEnable() {},
  onLoad() {},
  onActivate(ctx) { /* subscribe to state, etc. */ },
  onSuspend() {},
  onResume() {},
  onDeactivate() {},
  onUnload() {},
  onUpdate(prevVersion) { /* migrate persisted settings */ },
  onRemove() {},
};
```

One state machine, ten hooks — see [ARCHITECTURE.md §11](ARCHITECTURE.md#11-companion-lifecycle) for what triggers each transition. Hooks are optional; unimplemented ones simply no-op.

## 5. State

```ts
import { state } from "@sidekick/sdk";

state.set("trackName", "Song Title");
const name = state.get("trackName");
state.subscribe("trackName", (value) => { /* ... */ });
```

Backed by the desktop-side State Engine ([ARCHITECTURE.md §5](ARCHITECTURE.md#5-state-engine)); every `set` becomes a patch pushed to subscribed mobile clients over the current Transport. Companion authors never see patches, Transports, or the IPC envelope directly — this is intentional API surface reduction.

## 6. Settings

```ts
import { settings } from "@sidekick/sdk";

const scene = settings.get("sceneName"); // from settings.schema.json
```

Read-only from the Companion's perspective; the user configures values once through the runtime's generated settings form.

## 7. Component Registry

The fixed set of components a `layout.json` (or Studio canvas) can place. Each maps to a React Native implementation in `mobile-runtime/src/components/`.

`Button` · `Toggle` · `Slider` · `Label` · `Image` · `Card` · `Grid` · `List` · `Terminal` · `Joystick` · `Touchpad` · `Keyboard` · `TextField` · `ColorPicker` · `ProgressBar` · `Chart` · `Tabs` · `Modal` · `Notification` · `CameraView` · `QRScanner` · `CustomCanvas`

Every component's props schema is part of the SDK's typed surface (`companion-sdk/runtime-types`), so both hand-written `layout.json` and Studio's property panel validate against the same types.

## 8. Virtual Companion Tree (VCT)

`layout.json` is authored data; the **VCT** is what the Renderer actually walks — a normalized structural tree decoupled from React Native specifics (see [ARCHITECTURE.md §13](ARCHITECTURE.md#13-virtual-companion-tree-vct)). Companion authors don't construct a VCT directly; it's a compile-time/load-time transform of `layout.json`. It's documented here because `logic.ts` authors doing advanced conditional rendering should understand that their `layout.json` bindings resolve into VCT node property diffs, which is what actually crosses the wire as a State Engine patch.

## 9. Event System

Two directions:
- **Mobile → Desktop**: user interaction (button press) → `ACTION` message → Companion's bound handler → typically a `request()` Intent call.
- **Desktop → Mobile**: `state.set()` → State Engine patch → Transport → mobile State Engine → VCT diff → Renderer update.

Full message shapes in [API_SPEC.md](API_SPEC.md).
