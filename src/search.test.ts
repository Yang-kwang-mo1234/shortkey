import { describe, expect, test } from "vitest";
import { sets } from "./data";
import { searchGroups, toJamo } from "./search";

const ids = (q: string) => searchGroups(sets, q).flatMap((g) => g.items.map((i) => i.title));

test.each([
  ["캡처", "캡처해서 복사"],
  ["스크린샷", "캡처해서 복사"],
  ["새폴더", "새 폴더로 묶기"],
  ["MISSION", "Mission Control 열기"],
  ["⌃⇧⌘4", "캡처해서 복사"],
  ["캡ㅊ", "캡처해서 복사"],
  ["스클", "캡처해서 복사"],
  ["클립보드로", "캡처해서 복사"],
])("%s → %s", (q, title) => expect(ids(q)).toContain(title));

test("키 이름", () => expect(ids("command").length).toBeGreaterThan(50));

test("추천이 먼저", () => expect(ids("캡처")[0]).toBe("캡처해서 복사"));

test("결과 없음", () => expect(searchGroups(sets, "없는단축키")).toEqual([]));

test("빈 묶음은 빠지고 묶음 정보는 남음", () => {
  const groups = searchGroups(sets, "새 폴더로 묶기");
  expect(groups).toHaveLength(1);
  expect(groups[0]).toMatchObject({ title: "파일 정리할 때", bundleId: "com.apple.finder" });
});

test("제목을 한 타씩 조합하는 동안 계속 찾음", () => {
  for (const q of ["ㅎ", "호", "화", "홤", "화며", "화면", "화면ㅈ", "화면자", "화면잠"])
    expect(ids(q), q).toContain("화면 잠그기");
});

describe("toJamo", () => {
  test.each([
    ["값", "ㄱㅏㅂㅅ"],
    ["ㄳ", "ㄱㅅ"],
    ["ㅘ", "ㅗㅏ"],
    ["과", "ㄱㅗㅏ"],
    ["Mac OS", "macos"],
    ["한".normalize("NFD"), "ㅎㅏㄴ"],
  ])("%s → %s", (text, jamo) => expect(toJamo(text)).toBe(jamo));
});

test.each([
  ["cmd c", "복사하기"],
  ["Cmd+C", "복사하기"],
  ["command shift 4", "선택한 부분 캡처"],
  ["⌘⇧4", "선택한 부분 캡처"],
  ["4 ⌘ ⇧", "선택한 부분 캡처"],
  ["ctrl left", "창 반쪽 붙이기"],
  ["opt delete", "단어 지우기"],
  ["cmd option escape", "멈춘 앱 끄기"],
  ["⌘ spa", "Spotlight 검색"],
])("키 조합 %s → %s", (q, title) => expect(ids(q)).toContain(title));

test("키 조합은 순서와 표기가 달라도 결과가 같음", () => {
  expect(ids("⌘⇧4")).toEqual(ids("⇧⌘4"));
  expect(ids("cmd shift 4")).toEqual(ids("⇧⌘4"));
  expect(ids("cmd k")).toEqual(ids("⌘K"));
});

test("키 조합에 맞지 않는 항목은 나오지 않음", () => {
  expect(ids("cmd c")).not.toContain("붙여넣기");
  expect(ids("cmd c")).not.toContain("제어 센터 열기");
  expect(ids("⌘⇧")).not.toContain("복사하기");
  expect(ids("cmd 없는키")).toEqual([]);
  expect(ids("cmd c v")).toEqual([]);
});
