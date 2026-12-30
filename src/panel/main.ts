import { bridge } from "../bridge";
import { sets } from "../data";
import { createPanel } from "./view";

const panel = createPanel(document.body, sets, {
  close: () => void bridge.hidePanel(),
  settings: () => void bridge.openSettings(),
});

async function open(bundleId: string | null) {
  panel.reset(bundleId);
  panel.setHotkey((await bridge.getSettings()).hotkey);
}

bridge.onPanelOpened((bundleId) => void open(bundleId));
void open(null);
