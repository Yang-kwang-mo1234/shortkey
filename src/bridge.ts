import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";

export interface Settings {
  hotkey: string;
  onboarded: boolean;
}

/** Every call into the Rust side. */
export const bridge = {
  getSettings: () => invoke<Settings>("get_settings"),
  setHotkey: (accelerator: string) => invoke<Settings>("set_hotkey", { accelerator }),
  startRecording: () => invoke<void>("start_recording"),
  cancelRecording: () => invoke<void>("cancel_recording"),
  hidePanel: () => invoke<void>("hide_panel"),
  openSettings: () => invoke<void>("open_settings"),
  getAutostart: () => invoke<boolean>("get_autostart"),
  setAutostart: (on: boolean) => invoke<void>("set_autostart", { on }),
  onPanelOpened(cb: (bundleId: string | null) => void): void {
    void listen<{ bundleId: string | null }>("panel-opened", (e) => cb(e.payload.bundleId));
  },
  onHotkeyConfirmed(cb: () => void): void {
    void listen("hotkey-confirmed", () => cb());
  },
  /** Reports why the hotkey could not be registered when the app started. */
  onHotkeyError(cb: (message: string) => void): void {
    void invoke<string | null>("take_hotkey_error").then((message) => {
      if (message !== null) cb(message);
    });
  },
};
