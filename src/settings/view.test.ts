import { beforeEach, expect, test, vi } from "vitest";
import { createSettings } from "./view";

function fakeApi() {
  let confirmed = () => {};
  let failed = (_message: string) => {};
  return {
    getSettings: vi.fn(async () => ({ hotkey: "Control+Alt+KeyK", onboarded: true })),
    setHotkey: vi.fn(async (hotkey: string) => ({ hotkey, onboarded: true })),
    startRecording: vi.fn(async () => {}),
    cancelRecording: vi.fn(async () => {}),
    getAutostart: vi.fn(async () => false),
    setAutostart: vi.fn(async (_on: boolean) => {}),
    onHotkeyConfirmed: (cb: () => void) => void (confirmed = cb),
    onHotkeyError: (cb: (message: string) => void) => void (failed = cb),
    confirm: () => confirmed(),
    fail: (message: string) => failed(message),
  };
}

let root: HTMLElement;
let api: ReturnType<typeof fakeApi>;

const button = (name: string) =>
  [...root.querySelectorAll("button")].find((b) => b.textContent === name)!;
const hotkey = () => root.querySelector("[data-hotkey]")!.textContent;
const status = () => root.querySelector('[role="status"]')!.textContent;
const autostart = () => root.querySelector<HTMLInputElement>('[role="switch"]')!;
const settle = () => new Promise((resolve) => setTimeout(resolve));

function press(code: string, init: KeyboardEventInit = {}) {
  const e = new KeyboardEvent("keydown", { bubbles: true, cancelable: true, code, ...init });
  root.dispatchEvent(e);
  return e;
}

beforeEach(async () => {
  root = document.createElement("div");
  document.body.replaceChildren(root);
  api = fakeApi();
  await createSettings(root, api);
});

test("처음 상태", () => {
  expect(hotkey()).toBe("⌃⌥K");
  expect(autostart().checked).toBe(false);
  expect(root.textContent).toContain("어디서든 ⌃⌥K를 누르면 단축키가 보여요");
});

test("설정 파일에 잘못 적힌 키는 적힌 그대로 표시", async () => {
  api.getSettings.mockResolvedValueOnce({ hotkey: "Control+Foo+KeyK", onboarded: true });
  await createSettings(root, api);
  expect(hotkey()).toBe("Control+Foo+KeyK");
  expect(root.textContent).toContain("어디서든 Control+Foo+KeyK를 누르면");
});

test("변경 클릭", () => {
  button("변경").click();
  expect(api.startRecording).toHaveBeenCalledTimes(1);
  expect(status()).toBe("새 키를 누르세요");
});

test("변경을 누르기 전에는 키를 읽지 않음", () => {
  expect(press("KeyJ", { ctrlKey: true, altKey: true }).defaultPrevented).toBe(false);
  expect(api.setHotkey).not.toHaveBeenCalled();
});

test("올바른 키와 확인", async () => {
  button("변경").click();
  press("ControlLeft", { ctrlKey: true });
  press("KeyJ", { ctrlKey: true, altKey: true });
  await settle();
  expect(api.setHotkey).toHaveBeenCalledExactlyOnceWith("Control+Alt+KeyJ");
  expect(hotkey()).toBe("⌃⌥J");
  expect(root.textContent).toContain("어디서든 ⌃⌥J를 누르면");
  expect(status()).toBe("지금 눌러서 확인해 보세요");
  api.confirm();
  expect(status()).toBe("잘 동작해요");
});

test("⌘Q는 거절하고 계속 기다림", async () => {
  button("변경").click();
  expect(press("KeyQ", { metaKey: true }).defaultPrevented).toBe(true);
  await settle();
  expect(status()).toContain("'앱 종료하기'에 쓰는 키예요");
  expect(api.setHotkey).not.toHaveBeenCalled();
  press("KeyJ", { ctrlKey: true });
  await settle();
  expect(api.setHotkey).toHaveBeenCalledWith("Control+KeyJ");
});

test("esc", () => {
  button("변경").click();
  press("Escape");
  expect(api.cancelRecording).toHaveBeenCalledTimes(1);
  expect(hotkey()).toBe("⌃⌥K");
  expect(status()).toBe("");
  press("KeyJ", { ctrlKey: true });
  expect(api.setHotkey).not.toHaveBeenCalled();
});

test("취소 버튼", () => {
  button("변경").click();
  button("취소").click();
  expect(api.cancelRecording).toHaveBeenCalledTimes(1);
  expect(button("변경")).toBeDefined();
});

test("적용 실패", async () => {
  api.setHotkey.mockRejectedValueOnce("이 키를 등록하지 못했어요");
  button("변경").click();
  press("KeyJ", { ctrlKey: true });
  await settle();
  expect(status()).toBe("이 키를 등록하지 못했어요");
  expect(hotkey()).toBe("⌃⌥K");
});

test("기본값으로", async () => {
  button("기본값으로").click();
  await settle();
  expect(api.setHotkey).toHaveBeenCalledExactlyOnceWith("Control+Alt+KeyK");
});

test("새 키를 기다리는 중에 다른 앱으로 가면 취소", () => {
  button("변경").click();
  window.dispatchEvent(new Event("blur"));
  expect(api.cancelRecording).toHaveBeenCalledTimes(1);
  expect(status()).toBe("");
});

test("확인하지 않고 다른 앱으로 가면 확인을 끝냄", async () => {
  button("기본값으로").click();
  await settle();
  window.dispatchEvent(new Event("blur"));
  expect(api.cancelRecording).toHaveBeenCalledTimes(1);
  expect(status()).toBe("");
});

test("평소에는 다른 앱으로 가도 아무 일도 없음", () => {
  window.dispatchEvent(new Event("blur"));
  expect(api.cancelRecording).not.toHaveBeenCalled();
});

test("시작할 때 등록하지 못한 이유 표시", () => {
  api.fail("이 키를 등록하지 못했어요");
  expect(status()).toBe("이 키를 등록하지 못했어요");
});

test("자동 실행", async () => {
  autostart().click();
  await settle();
  expect(api.setAutostart).toHaveBeenCalledExactlyOnceWith(true);
  expect(autostart().checked).toBe(true);
});

test("자동 실행 실패", async () => {
  api.setAutostart.mockRejectedValueOnce("자동 실행을 바꾸지 못했어요");
  autostart().click();
  await settle();
  expect(autostart().checked).toBe(false);
  expect(root.textContent).toContain("자동 실행을 바꾸지 못했어요");
});
