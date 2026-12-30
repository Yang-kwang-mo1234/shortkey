import { expect, test } from "vitest";
import { sets } from "./data";
import { orderGroups } from "./order";

test("순서", () => {
  const g = sets[0].groups;
  expect(orderGroups(g, "com.apple.Safari")[0].title).toBe("웹 페이지 볼 때");
  expect(orderGroups(g, "com.apple.finder")[0].title).toBe("파일 정리할 때");
  expect(orderGroups(g, "com.other")).toEqual(g);
  expect(orderGroups(g, null)).toEqual(g);
});

test("앞으로 옮긴 묶음 말고는 기본 순서를 지킴", () => {
  expect(orderGroups(sets[1].groups, "com.apple.finder").map((g) => g.title)).toEqual([
    "Finder", "기본 조작", "앱과 창", "창 배치", "시스템", "글자와 커서",
  ]);
});
