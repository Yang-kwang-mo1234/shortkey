import { expect, test } from "vitest";
import { sets } from "./data";
import type { Keys, Mod } from "./data/types";
import { acceleratorLabels, fromAccelerator, keyLabels, readHotkey, toAccelerator } from "./keys";

const ev = (code: string, ...mods: Exclude<Mod, "fn">[]) => ({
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

test("저장 형식은 조합 키 순서와 상관없이 같음", () => {
  expect(toAccelerator({ mods: ["cmd", "shift", "alt", "ctrl"], code: "KeyK" })).toBe(
    "Control+Alt+Shift+Command+KeyK",
  );
});

test("저장된 키 표시", () => {
  expect(acceleratorLabels("Control+Alt+KeyK")).toEqual(["⌃", "⌥", "K"]);
  expect(acceleratorLabels("Command+Shift+F5")).toEqual(["⇧", "⌘", "F5"]);
});

test.each(["Control+Foo+KeyK", "Ctrl+Alt+K", "Control+Alt+Nope", "Control+Alt+", "KeyK+Control"])(
  "직접 고친 키 '%s'는 일부만 보여 주지 않고 적힌 그대로 표시",
  (accelerator) => expect(acceleratorLabels(accelerator)).toEqual([accelerator]),
);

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

test.each(["MetaRight", "AltLeft", "ShiftRight", "CapsLock", "Fn"])(
  "%s만 누르면 계속 기다림",
  (code) => expect(readHotkey(ev(code)).kind).toBe("pending"),
);

test("⇧esc는 취소가 아니라 거절", () => {
  expect(readHotkey(ev("Escape", "shift")).kind).toBe("rejected");
});

test("fn이 들어간 단축키와는 겹치지 않음", () => {
  expect(readHotkey(ev("KeyF", "ctrl")).kind).toBe("ok");
});

test.each(["", "Unidentified", "Lang1", "MediaPlayPause", "constructor"])(
  "등록할 수 없는 키 '%s'는 거절",
  (code) =>
    expect(readHotkey(ev(code, "ctrl", "alt"))).toEqual({
      kind: "rejected",
      reason: "이 키는 쓸 수 없어요. 다른 키를 눌러 주세요",
    }),
);

test("목록에 있는 단축키는 여는 키로 쓸 수 없음", () => {
  const all = sets.flatMap((x) => x.groups.flatMap((g) => g.items));
  const pressable = all.filter(
    (s) => !s.keys.mods.includes("fn") && s.keys.mods.some((m) => m !== "shift"),
  );
  expect(pressable.length).toBeGreaterThan(90);
  for (const s of pressable) {
    const mods = s.keys.mods as Exclude<Mod, "fn">[];
    const result = readHotkey(ev(s.keys.code, ...mods));
    expect(result, s.id).toEqual({
      kind: "rejected",
      reason: expect.stringMatching(/^'.+'에 쓰는 키예요$/),
    });
  }
});
