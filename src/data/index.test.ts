import { expect, test } from "vitest";
import { sets } from "./index";

const items = (i: number) => sets[i].groups.flatMap((g) => g.items);

test("개수", () => {
  expect(sets.map((s) => s.title)).toEqual(["추천 20", "맥 기본 98"]);
  expect(sets[0].groups.map((g) => g.items.length)).toEqual([4, 4, 4, 4, 4]);
  expect(sets[1].groups.map((g) => g.items.length)).toEqual([16, 9, 9, 15, 30, 19]);
});

test("고유 이름과 빈 값", () => {
  const all = [...items(0), ...items(1)];
  expect(new Set(all.map((s) => s.id)).size).toBe(118);
  for (const s of all) {
    expect(s.title.trim()).not.toBe("");
    expect(s.keys.code).not.toBe("");
  }
});

test("같은 앱에서 같은 키가 겹치지 않음", () => {
  const sig = sets.flatMap((s) =>
    s.groups.flatMap((g) =>
      g.items.map((i) => `${g.bundleId ?? "*"}|${[...i.keys.mods].sort()}|${i.keys.code}`),
    ),
  );
  expect(new Set(sig).size).toBe(118);
});

test("앱 연결", () => {
  const ids = sets.map((s) => s.groups.filter((g) => g.bundleId).map((g) => g.bundleId));
  expect(ids).toEqual([["com.apple.finder", "com.apple.Safari"], ["com.apple.finder"]]);
});

test("추가 검색어는 1~4개이고 제목에 없는 말", () => {
  for (const s of [...items(0), ...items(1)]) {
    expect(s.keywords.length, s.id).toBeGreaterThanOrEqual(1);
    expect(s.keywords.length, s.id).toBeLessThanOrEqual(4);
    for (const k of s.keywords) {
      expect(k.trim(), s.id).not.toBe("");
      expect(s.title, s.id).not.toContain(k);
    }
  }
});

test("캡처 항목은 스크린샷으로도 찾을 수 있음", () => {
  const captures = [...items(0), ...items(1)].filter((s) => s.title.includes("캡처"));
  expect(captures).toHaveLength(4);
  for (const s of captures) expect(s.keywords, s.id).toContain("스크린샷");
});

test("조합 키와 키 위치 이름이 올바름", () => {
  const code =
    /^(Key[A-Z]|Digit[0-9]|F[0-9]+|Arrow(Up|Down|Left|Right)|Bracket(Left|Right)|Backquote|Backspace|Comma|Escape|Slash|Space|Tab)$/;
  for (const s of [...items(0), ...items(1)]) {
    expect(["fn", "ctrl", "alt", "shift", "cmd"], s.id).toEqual(
      expect.arrayContaining(s.keys.mods),
    );
    expect(s.keys.code, s.id).toMatch(code);
  }
});
