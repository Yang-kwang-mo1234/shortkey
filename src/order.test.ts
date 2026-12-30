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

test("맥 기본에서는 Finder 묶음이 앞으로 오고 나머지 순서는 그대로", () => {
  const titles = orderGroups(sets[1].groups, "com.apple.finder").map((g) => g.title);
  expect(titles).toEqual(["Finder", "기본 조작", "앱과 창", "창 배치", "시스템", "글자와 커서"]);
});
