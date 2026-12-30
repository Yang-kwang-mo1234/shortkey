import { expect, test } from "vitest";
import { keyLabels } from "./keys";
import { type MenuShortcut, menuGroups } from "./menu";

const item = (init: Partial<MenuShortcut>): MenuShortcut => ({
  path: ["파일"],
  title: "항목",
  char: null,
  virtualKey: null,
  glyph: null,
  modifiers: 0,
  ...init,
});
const labels = (init: Partial<MenuShortcut>) => {
  const shortcut = menuGroups([item(init)])[0]?.items[0];
  return shortcut && keyLabels(shortcut.keys).join("");
};

test("메뉴별로 묶고 메뉴 순서를 지킴", () => {
  const groups = menuGroups([
    item({ path: ["파일"], title: "새로운 탭", char: "T" }),
    item({ path: ["편집"], title: "복사", char: "C" }),
    item({ path: ["파일", "공유"], title: "보내기", char: "E" }),
  ]);
  expect(groups.map((g) => [g.title, g.items.map((s) => s.title)])).toEqual([
    ["파일", ["새로운 탭", "보내기"]],
    ["편집", ["복사"]],
  ]);
  expect(groups[0].items[1].description).toBe("공유");
  expect(new Set(groups.flatMap((g) => g.items.map((s) => s.id))).size).toBe(3);
});

test("조합 키", () => {
  expect(labels({ char: "T", modifiers: 0 })).toBe("⌘T");
  expect(labels({ char: "T", modifiers: 1 })).toBe("⇧⌘T");
  expect(labels({ char: "T", modifiers: 2 })).toBe("⌥⌘T");
  expect(labels({ char: "T", modifiers: 4 })).toBe("⌃⌘T");
  expect(labels({ char: "T", modifiers: 8 + 4 })).toBe("⌃T");
  expect(labels({ char: "F", modifiers: 8 + 16 })).toBe("fnF");
});

test.each([
  ["t", "⌘T"],
  ["1", "⌘1"],
  [",", "⌘,"],
  ["`", "⌘`"],
  ["?", "⌘?"],
  [" ", "⌘Space"],
  ["\b", "⌘⌫"],
  ["\r", "⌘↩"],
  ["\u001b", "⌘esc"],
  ["\uf700", "⌘↑"],
  ["\uf708", "⌘F5"],
])("글자 %j", (char, expected) => expect(labels({ char })).toBe(expected));

test("글자가 없으면 특수 키 정보로 읽음", () => {
  expect(labels({ glyph: 0x64 })).toBe("⌘←");
  expect(labels({ glyph: 0x73, modifiers: 8 })).toBe("F5");
  expect(labels({ virtualKey: 0x7e })).toBe("⌘↑");
  expect(labels({ char: "", virtualKey: 0x33 })).toBe("⌘⌫");
});

test("단축키가 없거나 읽을 수 없는 항목은 뺌", () => {
  expect(menuGroups([item({}), item({ glyph: 0, virtualKey: 0 }), item({ char: "\u0001" })])).toEqual([]);
  expect(menuGroups([item({ title: " ", char: "T" })])).toEqual([]);
});

test("같은 메뉴에서 이름과 키가 같으면 한 번만", () => {
  const twice = menuGroups([item({ char: "T" }), item({ char: "T" }), item({ char: "N" })]);
  expect(twice[0].items).toHaveLength(2);
});
