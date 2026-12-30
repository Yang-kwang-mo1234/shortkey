import type { bridge } from "../bridge";
import { el } from "../dom";
import { fromAccelerator, keyLabels, readHotkey, toAccelerator } from "../keys";

export type SettingsApi = Pick<
  typeof bridge,
  | "getSettings"
  | "setHotkey"
  | "startRecording"
  | "cancelRecording"
  | "onHotkeyConfirmed"
  | "onHotkeyError"
  | "getAutostart"
  | "setAutostart"
>;

const DEFAULT_HOTKEY = "Control+Alt+KeyK";

export async function createSettings(root: HTMLElement, api: SettingsApi): Promise<void> {
  /** `confirming`: a new hotkey works, and the user was asked to try it. */
  let state: "idle" | "recording" | "confirming" = "idle";

  const intro = el("p", { class: "intro" });
  const hotkey = el("span", { "data-hotkey": "" });
  const change = el("button", { type: "button", text: "변경" });
  const reset = el("button", { type: "button", text: "기본값으로" });
  const status = el("p", { role: "status" });
  const autostart = el("input", { type: "checkbox", role: "switch", id: "autostart" });
  const autostartError = el("p", { role: "alert" });

  function showHotkey(accelerator: string) {
    const labels = keyLabels(fromAccelerator(accelerator));
    hotkey.replaceChildren(...labels.map((label) => el("kbd", { text: label })));
    intro.textContent = `어디서든 ${labels.join("")}를 누르면 단축키가 보여요`;
  }

  function enter(next: typeof state, message = "", isError = false) {
    state = next;
    status.textContent = message;
    status.classList.toggle("error", isError);
    change.textContent = next === "recording" ? "취소" : "변경";
  }

  function record() {
    enter("recording", "새 키를 누르세요");
    void api.startRecording();
  }

  function cancel() {
    enter("idle");
    void api.cancelRecording();
  }

  async function apply(accelerator: string) {
    enter("idle");
    try {
      showHotkey((await api.setHotkey(accelerator)).hotkey);
      enter("confirming", "지금 눌러서 확인해 보세요");
    } catch (reason) {
      enter("idle", String(reason), true);
    }
  }

  change.addEventListener("click", () => (state === "recording" ? cancel() : record()));
  reset.addEventListener("click", () => void apply(DEFAULT_HOTKEY));
  root.addEventListener("keydown", (e) => {
    if (state !== "recording") return;
    e.preventDefault();
    const result = readHotkey(e);
    if (result.kind === "cancel") cancel();
    if (result.kind === "rejected") enter("recording", result.reason, true);
    if (result.kind === "ok") void apply(toAccelerator(result.keys));
  });
  // Left waiting, the hotkey would not open the panel from other apps.
  window.addEventListener("blur", () => {
    if (state !== "idle") cancel();
  });
  autostart.addEventListener("change", async () => {
    autostartError.textContent = "";
    try {
      await api.setAutostart(autostart.checked);
    } catch (reason) {
      autostart.checked = !autostart.checked;
      autostartError.textContent = String(reason);
    }
  });

  const [settings, startsAtLogin] = await Promise.all([
    api.getSettings(),
    api.getAutostart().catch(() => false),
  ]);
  showHotkey(settings.hotkey);
  autostart.checked = startsAtLogin;

  root.replaceChildren(
    intro,
    el(
      "section",
      {},
      el("h2", { text: "여는 키" }),
      el("div", { class: "row" }, hotkey, change, reset),
      status,
    ),
    el(
      "section",
      {},
      el(
        "div",
        { class: "row" },
        el("label", { for: "autostart", text: "로그인할 때 자동 실행" }),
        autostart,
      ),
      autostartError,
    ),
  );

  api.onHotkeyConfirmed(() => enter("idle", "잘 동작해요"));
  api.onHotkeyError((message) => enter("idle", message, true));
}
