import { beforeEach, expect, test, vi } from "vitest";
import { sets } from "../data";
import { createPanel, type PanelView } from "./view";

const on = { close: vi.fn(), settings: vi.fn() };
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
  panel.reset("com.apple.Safari");
  expect(search().value).toBe("");
  expect(selected()).toBe("추천 20");
  expect(groups()[0]).toContain("웹 페이지 볼 때");
  panel.reset(null);
  expect(groups()[0]).toContain("창이 너무 많을 때");
});

test("맥 기본 탭도 쓰던 앱을 먼저 보여줌", () => {
  panel.reset("com.apple.finder");
  tab("맥 기본 98").click();
  expect(groups()[0]).toContain("Finder");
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
