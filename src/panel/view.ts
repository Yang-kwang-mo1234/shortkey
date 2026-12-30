import type { FrontApp } from "../bridge";
import type { Group, Shortcut, ShortcutSet } from "../data/types";
import { el } from "../dom";
import { acceleratorLabels, keyLabels } from "../keys";
import { type AppShortcuts, menuGroups } from "../menu";
import { orderGroups } from "../order";
import { searchGroups } from "../search";

export interface PanelView {
  /** Back to how the panel looks when it opens. */
  reset(app: FrontApp | null): void;
  /** What the menus of the app given to `reset` contain. */
  setAppShortcuts(shortcuts: AppShortcuts): void;
  setHotkey(accelerator: string): void;
}

/** How a screen reader should say the key symbols. */
const SPOKEN: Record<string, string> = {
  "⌃": "Control",
  "⌥": "Option",
  "⇧": "Shift",
  "⌘": "Command",
  "←": "왼쪽 화살표",
  "→": "오른쪽 화살표",
  "↑": "위쪽 화살표",
  "↓": "아래쪽 화살표",
  "⌫": "Delete",
  esc: "Escape",
};

export function createPanel(
  root: HTMLElement,
  builtIn: ShortcutSet[],
  on: { close(): void; settings(): void; allowAccess(): void },
): PanelView {
  /** The first tab. Hidden while no app is known. */
  const appSet: ShortcutSet = { id: "app", title: "", groups: [] };
  const sets = [appSet, ...builtIn];
  let current = builtIn[0];
  let app: FrontApp | null = null;
  /** `null` while the menus are being read. */
  let appShortcuts: AppShortcuts | null = null;

  const search = el("input", {
    type: "text",
    placeholder: "하고 싶은 일을 입력하세요",
    "aria-label": "단축키 검색",
    autocomplete: "off",
    autocorrect: "off",
    spellcheck: "false",
  });
  const settings = el("button", { type: "button", class: "icon", "aria-label": "설정", text: "⚙︎" });
  const tabs = sets.map((set) => el("button", { type: "button", role: "tab", text: set.title }));
  const list = el("main");
  const hotkey = el("span");

  root.replaceChildren(
    el("header", {}, search, settings),
    el("nav", { role: "tablist", "aria-label": "단축키 목록" }, ...tabs),
    list,
    el("footer", {}, el("span", { text: "esc 닫기" }), hotkey),
  );

  function render() {
    const searching = search.value.trim() !== "";
    tabs.forEach((tab, i) =>
      tab.setAttribute("aria-selected", String(!searching && sets[i] === current)),
    );
    list.scrollTop = 0;
    if (searching) {
      const found = searchGroups(sets, search.value);
      list.replaceChildren(
        found.length > 0
          ? renderGroups(found)
          : el("p", { class: "empty", role: "status", text: "찾는 단축키가 없어요" }),
      );
      return;
    }
    const groups = orderGroups(current.groups, app?.bundleId ?? null);
    if (current !== appSet || groups.length > 0) {
      list.replaceChildren(renderGroups(groups));
      return;
    }
    list.replaceChildren(renderNotice());
    // Something useful to look at when the app's own shortcuts are not available.
    if (appShortcuts)
      list.append(renderGroups(orderGroups(builtIn[0].groups, app?.bundleId ?? null)));
  }

  function renderNotice(): HTMLElement {
    if (appShortcuts?.status === "denied") {
      const allow = el("button", { type: "button", text: "권한 허용하기" });
      allow.addEventListener("click", () => on.allowAccess());
      const text = `${app?.name}의 단축키를 보려면 설정의 ‘시스템 및 앱 보호 기능 오버라이드’에서 Shortkey를 켜 주세요`;
      return el("div", { class: "notice", role: "status" }, el("span", { text }), allow);
    }
    const text = !appShortcuts
      ? `${app?.name}의 단축키를 읽고 있어요`
      : appShortcuts.status === "failed"
        ? `${app?.name}의 단축키를 읽지 못했어요`
        : `${app?.name}의 메뉴에는 단축키가 없어요`;
    return el("p", { class: "notice", role: "status", text });
  }

  function showAppTab() {
    const count = appSet.groups.reduce((sum, group) => sum + group.items.length, 0);
    appSet.title = count > 0 ? `${app?.name} ${count}` : (app?.name ?? "");
    tabs[0].textContent = appSet.title;
    tabs[0].hidden = app === null;
  }

  function select(set: ShortcutSet) {
    current = set;
    search.value = "";
    render();
  }

  search.addEventListener("input", render);
  settings.addEventListener("click", () => on.settings());
  tabs.forEach((tab, i) => tab.addEventListener("click", () => select(sets[i])));
  // Keep typing possible after a click anywhere in the panel.
  root.addEventListener("mousedown", (e) => {
    if (e.target !== search) e.preventDefault();
  });
  root.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      // While composing Hangul, esc only ends the composition. WebKit reports
      // that key press as 229, after `isComposing` is already false.
      if (!e.isComposing && e.keyCode !== 229) on.close();
      return;
    }
    const set = e.metaKey && !e.ctrlKey && !e.altKey && !e.shiftKey
      ? sets.filter((s) => s !== appSet || app)[["Digit1", "Digit2", "Digit3"].indexOf(e.code)]
      : undefined;
    if (set) {
      e.preventDefault();
      select(set);
    }
  });

  return {
    reset(next) {
      app = next;
      appShortcuts = null;
      appSet.groups = [];
      showAppTab();
      select(app ? appSet : builtIn[0]);
      search.focus();
    },
    setAppShortcuts(shortcuts) {
      appShortcuts = shortcuts;
      appSet.groups = shortcuts.status === "ok" ? menuGroups(shortcuts.items) : [];
      showAppTab();
      // Another tab keeps its place.
      if (current === appSet || search.value.trim() !== "") render();
    },
    setHotkey(accelerator) {
      hotkey.textContent = `${acceleratorLabels(accelerator).join("")} 열고 닫기`;
    },
  };
}

function renderGroups(groups: Group[]): HTMLElement {
  return el("div", { class: "columns" }, ...groups.map(renderGroup));
}

function renderGroup(group: Group): HTMLElement {
  const heading = el("h2", { text: group.title });
  if (group.note) heading.append(el("small", { text: ` · ${group.note}` }));
  return el("section", {}, heading, el("ul", {}, ...group.items.map(renderShortcut)));
}

function renderShortcut(shortcut: Shortcut): HTMLElement {
  const labels = keyLabels(shortcut.keys);
  const keys = el("span", {
    class: "keys",
    role: "img",
    "aria-label": labels.map((label) => SPOKEN[label] ?? label).join(" "),
  });
  keys.append(...labels.map((label) => el("kbd", { text: label })));
  return el(
    "li",
    { "data-shortcut": shortcut.id },
    keys,
    el("span", { class: "title", text: shortcut.title }),
    el("span", { class: "description", text: shortcut.description }),
  );
}
