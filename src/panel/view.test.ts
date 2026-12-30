import { beforeEach, expect, test, vi } from "vitest";
import { sets } from "../data";
import type { AppShortcuts } from "../menu";
import { createPanel, type PanelView } from "./view";

const on = { close: vi.fn(), settings: vi.fn(), allowAccess: vi.fn() };
const safari = { pid: 1, name: "Safari", bundleId: "com.apple.Safari" };
const finder = { pid: 2, name: "Finder", bundleId: "com.apple.finder" };
const menuItem = { virtualKey: null, glyph: null, modifiers: 0 };
const menu: AppShortcuts = {
  status: "ok",
  items: [
    { ...menuItem, path: ["파일"], title: "새로운 탭", char: "T" },
    { ...menuItem, path: ["방문 기록"], title: "방문 기록 보기", char: "Y" },
  ],
};
let root: HTMLElement;
let panel: PanelView;

const search = () => root.querySelector<HTMLInputElement>("input")!;
const shown = () => [...root.querySelectorAll<HTMLElement>("[data-shortcut]")];
const groups = () => [...root.querySelectorAll("h2")].map((h) => h.textContent);
const tab = (name: string) =>
  [...root.querySelectorAll<HTMLElement>('[role="tab"]')].find((t) => t.textContent === name)!;
const selected = () => root.querySelector('[role="tab"][aria-selected="true"]')?.textContent;

function type(text: string) {
  search().value = text;
  search().dispatchEvent(new InputEvent("input", { bubbles: true }));
}

function press(init: KeyboardEventInit) {
  const e = new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init });
  search().dispatchEvent(e);
  return e;
}

beforeEach(() => {
  vi.clearAllMocks();
  root = document.createElement("div");
  document.body.replaceChildren(root);
  panel = createPanel(root, sets, on);
  panel.reset(null);
});

test("처음 상태", () => {
  expect(shown()).toHaveLength(20);
  expect(document.activeElement).toBe(search());
  expect(selected()).toBe("추천 20");
});

test("탭 전환", () => {
  expect(press({ code: "Digit2", key: "2", metaKey: true }).defaultPrevented).toBe(true);
  expect(shown()).toHaveLength(98);
  expect(selected()).toBe("맥 기본 98");
  press({ code: "Digit1", key: "1", metaKey: true });
  expect(shown()).toHaveLength(20);
  tab("맥 기본 98").click();
  expect(shown()).toHaveLength(98);
  tab("추천 20").click();
  expect(shown()).toHaveLength(20);
});

test("⌘ 없이 누른 숫자는 탭을 바꾸지 않음", () => {
  expect(press({ code: "Digit2", key: "2" }).defaultPrevented).toBe(false);
  expect(shown()).toHaveLength(20);
});

test("검색은 보고 있는 탭과 상관없음", () => {
  tab("맥 기본 98").click();
  type("캡처해서");
  expect(shown().map((e) => e.dataset.shortcut)).toEqual(["rec-capture-to-clipboard"]);
  expect(selected()).toBeUndefined();
});

test("결과 없음", () => {
  type("없는단축키");
  expect(shown()).toHaveLength(0);
  expect(root.textContent).toContain("찾는 단축키가 없어요");
});

test("검색을 지우면 보고 있던 탭으로 돌아감", () => {
  tab("맥 기본 98").click();
  type("캡처");
  type("");
  expect(shown()).toHaveLength(98);
  type("  ");
  expect(shown()).toHaveLength(98);
});

test("검색 중에 탭을 고르면 검색을 지우고 그 탭을 보여줌", () => {
  type("캡처");
  press({ code: "Digit2", key: "2", metaKey: true });
  expect(search().value).toBe("");
  expect(shown()).toHaveLength(98);
});

test("다시 열기", () => {
  tab("맥 기본 98").click();
  type("캡처");
  panel.reset(safari);
  expect(search().value).toBe("");
  expect(selected()).toBe("Safari");
  tab("추천 20").click();
  expect(groups()[0]).toContain("웹 페이지 볼 때");
  panel.reset(null);
  expect(groups()[0]).toContain("창이 너무 많을 때");
});

test("맥 기본 탭도 쓰던 앱을 먼저 보여줌", () => {
  panel.reset(finder);
  tab("맥 기본 98").click();
  expect(groups()[0]).toContain("Finder");
});

test("첫 화면은 쓰던 앱의 단축키", () => {
  panel.reset(safari);
  expect(shown()).toHaveLength(0);
  expect(root.textContent).toContain("Safari의 단축키를 읽고 있어요");
  panel.setAppShortcuts(menu);
  expect(selected()).toBe("Safari 2");
  expect(groups()).toEqual(["파일", "방문 기록"]);
  expect(shown()).toHaveLength(2);
});

test("앱 탭이 있으면 ⌘1은 앱, ⌘2는 추천, ⌘3은 맥 기본", () => {
  panel.reset(safari);
  panel.setAppShortcuts(menu);
  press({ code: "Digit3", metaKey: true });
  expect(selected()).toBe("맥 기본 98");
  press({ code: "Digit2", metaKey: true });
  expect(selected()).toBe("추천 20");
  press({ code: "Digit1", metaKey: true });
  expect(selected()).toBe("Safari 2");
});

test("앱 단축키도 검색되고 먼저 나옴", () => {
  panel.reset(safari);
  panel.setAppShortcuts(menu);
  type("탭");
  expect(groups()[0]).toBe("파일");
  expect(shown()[0].textContent).toContain("새로운 탭");
});

test("읽는 중에 다른 탭으로 갔으면 그 탭에 머무름", () => {
  panel.reset(safari);
  tab("맥 기본 98").click();
  panel.setAppShortcuts(menu);
  expect(selected()).toBe("맥 기본 98");
  expect(shown()).toHaveLength(98);
});

test("읽는 중에 검색했으면 결과에 앱 단축키를 더함", () => {
  panel.reset(safari);
  type("방문기록");
  expect(shown()).toHaveLength(0);
  panel.setAppShortcuts(menu);
  expect(shown()).toHaveLength(1);
});

test("권한이 없으면 허용 버튼과 추천 목록", () => {
  panel.reset(safari);
  panel.setAppShortcuts({ status: "denied" });
  expect(root.textContent).toContain("Safari의 단축키를 보려면 설정의 ‘시스템 및 앱 보호 기능 오버라이드’에서 Shortkey를 켜 주세요");
  expect(shown()).toHaveLength(20);
  [...root.querySelectorAll("button")].find((b) => b.textContent === "권한 허용하기")!.click();
  expect(on.allowAccess).toHaveBeenCalledTimes(1);
});

test.each<[string, AppShortcuts]>([
  ["Safari의 단축키를 읽지 못했어요", { status: "failed" }],
  ["Safari의 메뉴에는 단축키가 없어요", { status: "ok", items: [] }],
])("%s", (message, result) => {
  panel.reset(safari);
  panel.setAppShortcuts(result);
  expect(root.textContent).toContain(message);
  expect(shown()).toHaveLength(20);
});

test("다른 앱에서 열면 앞 앱의 단축키가 남지 않음", () => {
  panel.reset(safari);
  panel.setAppShortcuts(menu);
  panel.reset(finder);
  expect(selected()).toBe("Finder");
  type("방문 기록 보기");
  expect(shown()).toHaveLength(0);
});

test("esc", () => {
  press({ key: "Escape", code: "Escape" });
  expect(on.close).toHaveBeenCalledTimes(1);
});

test("조합 중 esc", () => {
  press({ key: "Escape", code: "Escape", isComposing: true });
  press({ key: "Escape", code: "Escape", keyCode: 229 });
  expect(on.close).not.toHaveBeenCalled();
});

test("여는 키 표시", () => {
  panel.setHotkey("Control+Alt+KeyK");
  expect(root.querySelector("footer")!.textContent).toContain("⌃⌥K 열고 닫기");
});

test("설정 버튼", () => {
  root.querySelector<HTMLElement>('button[aria-label="설정"]')!.click();
  expect(on.settings).toHaveBeenCalledTimes(1);
});

test("키를 읽을 수 있는 이름", () => {
  const label = (id: string) =>
    root.querySelector(`[data-shortcut="${id}"] [aria-label]`)!.getAttribute("aria-label");
  expect(label("rec-hide-others")).toBe("Option Command H");
  expect(label("rec-line-end")).toBe("Command 오른쪽 화살표");
});

test("목록을 눌러도 검색 칸의 포커스를 잃지 않음", () => {
  const e = new MouseEvent("mousedown", { bubbles: true, cancelable: true });
  shown()[0].dispatchEvent(e);
  expect(e.defaultPrevented).toBe(true);
});

test("데이터는 글자로만 넣음", () => {
  const item = { ...sets[0].groups[0].items[0], title: "<img src=x>" };
  const set = { ...sets[0], groups: [{ ...sets[0].groups[0], items: [item] }] };
  createPanel(root, [set], on).reset(null);
  expect(root.querySelector("img")).toBeNull();
  expect(root.textContent).toContain("<img src=x>");
});
