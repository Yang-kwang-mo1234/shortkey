import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import type { AppShortcuts } from "./menu";

export interface Settings {
  hotkey: string;
  onboarded: boolean;
}

/** The app in front when the panel opened. */
export interface FrontApp {
  pid: number;
  name: string;
  bundleId: string | null;
}

/** Every call into the Rust side. */
export const bridge = {
  getSettings: () => invoke<Settings>("get_settings"),
  setHotkey: (accelerator: string) => invoke<Settings>("set_hotkey", { accelerator }),
  startRecording: () => invoke<void>("start_recording"),
  cancelRecording: () => invoke<void>("cancel_recording"),
  hidePanel: () => invoke<void>("hide_panel"),
  /** False while the search field is not ready to take text. */
  activateInput: () => invoke<boolean>("activate_input"),
  readAppShortcuts: (pid: number) => invoke<AppShortcuts>("read_app_shortcuts", { pid }),
  requestAccess: () => invoke<void>("request_access"),
  openSettings: () => invoke<void>("open_settings"),
  getAutostart: () => invoke<boolean>("get_autostart"),
  setAutostart: (on: boolean) => invoke<void>("set_autostart", { on }),
  onPanelOpened(cb: (app: FrontApp | null) => void): void {
    void listen<{ app: FrontApp | null }>("panel-opened", (e) => cb(e.payload.app));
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
