import { request, state } from "@sidekick/sdk";
import type { CompanionLifecycle } from "@sidekick/sdk";

const lifecycle: CompanionLifecycle = {
  onActivate() {
    state.set("scenes", []);
    state.set("isStreaming", false);
    state.set("isRecording", false);
  },
};

export async function onToggleStream(next: boolean) {
  await request("obs.toggleStream", { streaming: next });
  state.set("isStreaming", next);
}

export default lifecycle;
