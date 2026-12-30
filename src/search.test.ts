import { expect, test } from "vitest";
import { sets } from "./data";
import { searchGroups, toJamo } from "./search";

const ids = (q: string) => searchGroups(sets, q).flatMap((g) => g.items.map((i) => i.title));

test("낱자로 풀기", () => {
  expect(toJamo("캡처")).toBe("ㅋㅐㅂㅊㅓ");
  expect(toJamo("몫 과")).toBe("ㅁㅗㄱㅅㄱㅗㅏ");
  expect(toJamo("ㄳ")).toBe("ㄱㅅ");
  expect(toJamo("Mission Control")).toBe("missioncontrol");
  expect(toJamo("캡처".normalize("NFD"))).toBe("ㅋㅐㅂㅊㅓ");
});

test.each([
  ["캡처", "캡처해서 복사"],
  ["스크린샷", "캡처해서 복사"],
  ["새폴더", "새 폴더로 묶기"],
  ["MISSION", "Mission Control 열기"],
  ["⌃⇧⌘4", "캡처해서 복사"],
  ["캡ㅊ", "캡처해서 복사"],
  ["스클", "캡처해서 복사"],
  ["클립보드", "캡처해서 복사"],
])("%s → %s", (q, title) => expect(ids(q)).toContain(title));

test("키 이름", () => {
  const withCmd = sets.flatMap((s) =>
    s.groups.flatMap((g) => g.items.filter((i) => i.keys.mods.includes("cmd"))),
  );
  expect(withCmd.length).toBeGreaterThan(50);
  for (const name of ["command", "cmd"])
    expect(ids(name)).toEqual(expect.arrayContaining(withCmd.map((i) => i.title)));
  expect(ids("option")).toContain("단어 지우기");
  expect(ids("option")).not.toContain("복사하기");
});

test("추천이 먼저", () => expect(ids("캡처")[0]).toBe("캡처해서 복사"));

test("결과 없음", () => expect(searchGroups(sets, "없는단축키")).toEqual([]));

test("일치하는 항목만 남기고 원본은 바꾸지 않음", () => {
  const before = structuredClone(sets);
  const found = searchGroups(sets, "캡처해서");
  expect(found.map((g) => g.title)).toEqual(["급할 때, 자리 비울 때"]);
  expect(found[0].items).toHaveLength(1);
  expect(sets).toEqual(before);
});
