import { expect, test } from "vitest";
import { sets } from "./data";
import type { Keys, Mod } from "./data/types";
import { fromAccelerator, keyLabels, readHotkey, toAccelerator } from "./keys";

const ev = (code: string, ...mods: Mod[]) => ({
  code,
  metaKey: mods.includes("cmd"),
  ctrlKey: mods.includes("ctrl"),
  altKey: mods.includes("alt"),
  shiftKey: mods.includes("shift"),
});

test("표시", () => {
  expect(keyLabels({ mods: ["cmd", "alt"], code: "KeyH" })).toEqual(["⌥", "⌘", "H"]);
  expect(keyLabels({ mods: ["ctrl", "fn"], code: "ArrowLeft" })).toEqual(["fn", "⌃", "←"]);
  expect(keyLabels({ mods: [], code: "Space" })).toEqual(["Space"]);
});

test("118개 모두 이름이 있음", () => {
  for (const s of sets.flatMap((x) => x.groups.flatMap((g) => g.items)))
    expect(keyLabels(s.keys).at(-1)).not.toMatch(/^(Key|Digit|Arrow|Back|Bracket)/);
});

test("저장 형식 왕복", () => {
  const k: Keys = { mods: ["ctrl", "alt"], code: "KeyK" };
  expect(toAccelerator(k)).toBe("Control+Alt+KeyK");
  expect(fromAccelerator("Control+Alt+KeyK")).toEqual(k);
  expect(toAccelerator({ mods: ["shift", "cmd"], code: "F5" })).toBe("Shift+Command+F5");
});

test("저장할 수 없는 형식은 오류", () => {
  expect(() => toAccelerator({ mods: ["fn"], code: "KeyH" })).toThrow();
  expect(() => fromAccelerator("Hyper+KeyK")).toThrow();
});

test("입력 판정", () => {
  expect(readHotkey(ev("ControlLeft", "ctrl")).kind).toBe("pending");
  expect(readHotkey(ev("Escape")).kind).toBe("cancel");
  expect(readHotkey(ev("KeyK", "ctrl", "alt"))).toEqual({
    kind: "ok",
    keys: { mods: ["ctrl", "alt"], code: "KeyK" },
  });
  expect(readHotkey(ev("KeyK", "shift"))).toEqual({
    kind: "rejected",
    reason: "⌘, ⌃, ⌥ 중 하나를 함께 눌러 주세요",
  });
  expect(readHotkey(ev("KeyQ", "cmd"))).toEqual({
    kind: "rejected",
    reason: "'앱 종료하기'에 쓰는 키예요",
  });
  expect(readHotkey(ev("Escape", "alt", "cmd")).kind).toBe("rejected");
});

test("한글 입력 상태여도 키 위치로 읽음", () => {
  const e = { ...ev("KeyK", "ctrl", "alt"), key: "ㅏ" };
  expect(readHotkey(e).kind).toBe("ok");
});

test("알 수 없는 키는 거절", () => {
  for (const code of ["", "Unidentified", "Lang1"])
    expect(readHotkey(ev(code, "ctrl", "alt"))).toEqual({
      kind: "rejected",
      reason: "여는 키로 쓸 수 없는 키예요",
    });
});

test("fn과 화살표를 누르면 Home으로 들어와도 겹침을 찾음", () => {
  expect(readHotkey(ev("Home", "ctrl"))).toEqual({
    kind: "rejected",
    reason: "'창 반쪽 붙이기'에 쓰는 키예요",
  });
  expect(readHotkey(ev("Home", "ctrl", "alt")).kind).toBe("ok");
});
