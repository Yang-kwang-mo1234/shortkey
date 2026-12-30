import { sets } from "./data";
import type { Keys, Mod } from "./data/types";

/** In display order. fn has no accelerator name because a hotkey cannot use it. */
const MODS: { mod: Mod; label: string; accelerator?: string }[] = [
  { mod: "fn", label: "fn" },
  { mod: "ctrl", label: "⌃", accelerator: "Control" },
  { mod: "alt", label: "⌥", accelerator: "Alt" },
  { mod: "shift", label: "⇧", accelerator: "Shift" },
  { mod: "cmd", label: "⌘", accelerator: "Command" },
];

/** Labels of the keys a hotkey can use, by `KeyboardEvent.code`. */
const KEY_LABELS = new Map<string, string>([
  ...[..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"].map((c) => [`Key${c}`, c] as const),
  ...[..."0123456789"].map((c) => [`Digit${c}`, c] as const),
  ...Array.from({ length: 20 }, (_, i) => [`F${i + 1}`, `F${i + 1}`] as const),
  ["ArrowLeft", "←"],
  ["ArrowRight", "→"],
  ["ArrowUp", "↑"],
  ["ArrowDown", "↓"],
  ["Backquote", "`"],
  ["Minus", "-"],
  ["Equal", "="],
  ["BracketLeft", "["],
  ["BracketRight", "]"],
  ["Backslash", "\\"],
  ["Semicolon", ";"],
  ["Quote", "'"],
  ["Comma", ","],
  ["Period", "."],
  ["Slash", "/"],
  ["Space", "Space"],
  ["Tab", "Tab"],
  ["Enter", "↩"],
  ["Escape", "esc"],
  ["Backspace", "⌫"],
  ["Delete", "⌦"],
  ["Home", "Home"],
  ["End", "End"],
  ["PageUp", "Page Up"],
  ["PageDown", "Page Down"],
]);

const MODIFIER_CODE = /^((Control|Alt|Shift|Meta)(Left|Right)|CapsLock|Fn)$/;

/** Key labels in the order fn ⌃ ⌥ ⇧ ⌘, with the main key last. */
export function keyLabels(keys: Keys): string[] {
  const mods = MODS.filter((m) => keys.mods.includes(m.mod)).map((m) => m.label);
  return [...mods, KEY_LABELS.get(keys.code) ?? keys.code];
}

export function toAccelerator(keys: Keys): string {
  const mods = MODS.filter((m) => m.accelerator && keys.mods.includes(m.mod));
  return [...mods.map((m) => m.accelerator), keys.code].join("+");
}

/** Reads what `toAccelerator` writes. */
export function fromAccelerator(accelerator: string): Keys {
  const parts = accelerator.split("+");
  const code = parts.pop()!;
  const mods = MODS.filter((m) => m.accelerator && parts.includes(m.accelerator));
  return { mods: mods.map((m) => m.mod), code };
}

/**
 * Labels for a stored hotkey. The settings file can be edited by hand, so anything
 * `toAccelerator` would not write is shown as it is, not with the unknown parts missing.
 */
export function acceleratorLabels(accelerator: string): string[] {
  const parts = accelerator.split("+");
  const code = parts.pop()!;
  const known = KEY_LABELS.has(code) && parts.every((p) => MODS.some((m) => m.accelerator === p));
  return known ? keyLabels(fromAccelerator(accelerator)) : [accelerator];
}

export type RecordResult =
  /** Only modifier keys are down so far. */
  | { kind: "pending" }
  /** esc on its own. */
  | { kind: "cancel" }
  | { kind: "rejected"; reason: string }
  | { kind: "ok"; keys: Keys };

/** Judges a key press as a new hotkey, by key position so the input language does not matter. */
export function readHotkey(
  e: Pick<KeyboardEvent, "code" | "metaKey" | "ctrlKey" | "altKey" | "shiftKey">,
): RecordResult {
  if (MODIFIER_CODE.test(e.code)) return { kind: "pending" };

  const mods: Mod[] = [];
  if (e.ctrlKey) mods.push("ctrl");
  if (e.altKey) mods.push("alt");
  if (e.shiftKey) mods.push("shift");
  if (e.metaKey) mods.push("cmd");

  if (e.code === "Escape" && mods.length === 0) return { kind: "cancel" };
  if (!e.metaKey && !e.ctrlKey && !e.altKey)
    return { kind: "rejected", reason: "⌘, ⌃, ⌥ 중 하나를 함께 눌러 주세요" };
  if (!KEY_LABELS.has(e.code))
    return { kind: "rejected", reason: "이 키는 쓸 수 없어요. 다른 키를 눌러 주세요" };

  const keys: Keys = { mods, code: e.code };
  const taken = findShortcut(keys);
  if (taken) return { kind: "rejected", reason: `'${taken.title}'에 쓰는 키예요` };
  return { kind: "ok", keys };
}

function findShortcut(keys: Keys) {
  const signature = keyLabels(keys).join(" ");
  return sets
    .flatMap((s) => s.groups.flatMap((g) => g.items))
    .find((s) => keyLabels(s.keys).join(" ") === signature);
}
