import { sets } from "./data";
import type { Keys, Mod } from "./data/types";

const MODS: { mod: Mod; label: string; accelerator?: string }[] = [
  { mod: "fn", label: "fn" },
  { mod: "ctrl", label: "⌃", accelerator: "Control" },
  { mod: "alt", label: "⌥", accelerator: "Alt" },
  { mod: "shift", label: "⇧", accelerator: "Shift" },
  { mod: "cmd", label: "⌘", accelerator: "Command" },
];

const LABELS: Record<string, string> = {
  ArrowLeft: "←",
  ArrowRight: "→",
  ArrowUp: "↑",
  ArrowDown: "↓",
  Backquote: "`",
  Backslash: "\\",
  Backspace: "⌫",
  BracketLeft: "[",
  BracketRight: "]",
  Comma: ",",
  Delete: "⌦",
  End: "End",
  Enter: "↩",
  Equal: "=",
  Escape: "esc",
  Home: "Home",
  Minus: "-",
  PageDown: "Page Down",
  PageUp: "Page Up",
  Period: ".",
  Quote: "'",
  Semicolon: ";",
  Slash: "/",
  Space: "Space",
  Tab: "Tab",
};

/** 맥은 fn과 함께 누른 화살표와 ⌫를 다른 키로 알려 준다. */
const FN_KEYS: Record<string, string> = {
  Home: "ArrowLeft",
  End: "ArrowRight",
  PageUp: "ArrowUp",
  PageDown: "ArrowDown",
  Delete: "Backspace",
};

function codeLabel(code: string): string | undefined {
  return LABELS[code] ?? /^(?:Key([A-Z])|Digit(\d)|(F\d{1,2}))$/.exec(code)?.slice(1).find(Boolean);
}

export function keyLabels(keys: Keys): string[] {
  const mods = MODS.filter((m) => keys.mods.includes(m.mod)).map((m) => m.label);
  return [...mods, codeLabel(keys.code) ?? keys.code];
}

export function toAccelerator(keys: Keys): string {
  const mods = MODS.filter((m) => keys.mods.includes(m.mod)).map((m) => {
    if (!m.accelerator) throw new Error(`여는 키에 쓸 수 없는 조합 키: ${m.mod}`);
    return m.accelerator;
  });
  return [...mods, keys.code].join("+");
}

export function fromAccelerator(accelerator: string): Keys {
  const parts = accelerator.split("+");
  const code = parts.pop() ?? "";
  const mods = parts.map((part) => {
    const found = MODS.find((m) => m.accelerator === part);
    if (!found) throw new Error(`알 수 없는 여는 키: ${accelerator}`);
    return found.mod;
  });
  return { mods, code };
}

export type RecordResult =
  | { kind: "pending" }
  | { kind: "cancel" }
  | { kind: "rejected"; reason: string }
  | { kind: "ok"; keys: Keys };

const signature = (keys: Keys) => [...keys.mods].sort().join("+") + "|" + keys.code;

function findOverlap(keys: Keys): string | undefined {
  const wanted = [signature(keys)];
  const base = FN_KEYS[keys.code];
  if (base) wanted.push(signature({ mods: ["fn", ...keys.mods], code: base }));
  return sets
    .flatMap((s) => s.groups.flatMap((g) => g.items))
    .find((s) => wanted.includes(signature(s.keys)))?.title;
}

export function readHotkey(
  e: Pick<KeyboardEvent, "code" | "metaKey" | "ctrlKey" | "altKey" | "shiftKey">,
): RecordResult {
  if (/^(Control|Alt|Shift|Meta)(Left|Right)$|^(Fn|CapsLock)$/.test(e.code)) return { kind: "pending" };

  const mods: Mod[] = [];
  if (e.ctrlKey) mods.push("ctrl");
  if (e.altKey) mods.push("alt");
  if (e.shiftKey) mods.push("shift");
  if (e.metaKey) mods.push("cmd");

  if (e.code === "Escape" && mods.length === 0) return { kind: "cancel" };
  if (!codeLabel(e.code)) return { kind: "rejected", reason: "여는 키로 쓸 수 없는 키예요" };
  if (!e.ctrlKey && !e.altKey && !e.metaKey)
    return { kind: "rejected", reason: "⌘, ⌃, ⌥ 중 하나를 함께 눌러 주세요" };

  const keys: Keys = { mods, code: e.code };
  const overlap = findOverlap(keys);
  if (overlap) return { kind: "rejected", reason: `'${overlap}'에 쓰는 키예요` };
  return { kind: "ok", keys };
}
