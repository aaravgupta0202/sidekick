import { request, state } from "@sidekick/sdk";
import type { CompanionLifecycle } from "@sidekick/sdk";

const lifecycle: CompanionLifecycle = {
  onActivate() {
    state.set("trackName", "—");
    state.set("artistName", "—");
    state.set("volume", 50);
  },
};

export async function onVolumeChange(value: number) {
  await request("media.setVolume", { value });
  state.set("volume", value);
}

export default lifecycle;
