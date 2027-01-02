import { bridge, type FrontApp } from "../bridge";
import { sets } from "../data";
import type { AppShortcuts } from "../menu";
import { connectKeyboard } from "./input";
import { createPanel } from "./view";

const panel = createPanel(document.body, sets, {
  close: () => void bridge.hidePanel(),
  settings: () => void bridge.openSettings(),
  allowAccess: () => void bridge.requestAccess(),
});

let openings = 0;

async function open(app: FrontApp | null) {
  const opening = ++openings;
  panel.reset(app);
  void bridge.getSettings().then((settings) => panel.setHotkey(settings.hotkey));
  if (!app) return;
  const shortcuts = await bridge
    .readAppShortcuts(app.pid)
    .catch((): AppShortcuts => ({ status: "failed" }));
  // The panel may be open over another app by now.
  if (opening === openings) panel.setAppShortcuts(shortcuts);
}

bridge.onPanelOpened((app) => void open(app));
window.addEventListener("focus", () => void connectKeyboard(bridge.activateInput));
void open(null);
