import type { Group, Shortcut, ShortcutSet } from "../data/types";
import { el } from "../dom";
import { fromAccelerator, keyLabels } from "../keys";
import { orderGroups } from "../order";
import { searchGroups } from "../search";

export interface PanelView {
  /** Back to how the panel looks when it opens. */
  reset(bundleId: string | null): void;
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
  sets: ShortcutSet[],
  on: { close(): void; settings(): void },
): PanelView {
  let current = sets[0];
  let bundleId: string | null = null;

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
    const groups = searching
      ? searchGroups(sets, search.value)
      : orderGroups(current.groups, bundleId);
    tabs.forEach((tab, i) =>
      tab.setAttribute("aria-selected", String(!searching && sets[i] === current)),
    );
    list.replaceChildren(
      groups.length > 0
        ? el("div", { class: "columns" }, ...groups.map(renderGroup))
        : el("p", { class: "empty", role: "status", text: "찾는 단축키가 없어요" }),
    );
    list.scrollTop = 0;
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
      ? sets[["Digit1", "Digit2"].indexOf(e.code)]
      : undefined;
    if (set) {
      e.preventDefault();
      select(set);
    }
  });

  return {
    reset(id) {
      bundleId = id;
      select(sets[0]);
      search.focus();
    },
    setHotkey(accelerator) {
      hotkey.textContent = `${keyLabels(fromAccelerator(accelerator)).join("")} 열고 닫기`;
    },
  };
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
