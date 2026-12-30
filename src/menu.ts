import type { Group, Keys, Mod, Shortcut } from "./data/types";
import { keyLabels } from "./keys";

/** A menu item as macOS describes it. */
export interface MenuShortcut {
  /** Titles of the menus that lead to it, outermost first. */
  path: string[];
  title: string;
  char: string | null;
  virtualKey: number | null;
  glyph: number | null;
  modifiers: number;
}

export type AppShortcuts =
  | { status: "ok"; items: MenuShortcut[] }
  /** The user has not allowed this app to read other apps. */
  | { status: "denied" }
  | { status: "failed" };

/** Bits of AXMenuItemCmdModifiers. ⌘ is part of the shortcut unless its bit is set. */
const MOD_BITS: [Mod, number][] = [
  ["shift", 1],
  ["alt", 2],
  ["ctrl", 4],
  // Not in Apple's headers.
  ["fn", 16],
];
const NO_COMMAND = 8;

const functionKeys = (first: number, count: number, from = 1) =>
  Array.from({ length: count }, (_, i) => [first + i, `F${from + i}`] as const);

/** Characters without a printed form, by character code. From 0xF700 on they are AppKit's own. */
const CHAR_CODES = new Map<number, string>([
  [0x03, "Enter"],
  [0x08, "Backspace"],
  [0x09, "Tab"],
  [0x0d, "Enter"],
  [0x1b, "Escape"],
  [0x20, "Space"],
  [0x7f, "Delete"],
  [0xf700, "ArrowUp"],
  [0xf701, "ArrowDown"],
  [0xf702, "ArrowLeft"],
  [0xf703, "ArrowRight"],
  ...functionKeys(0xf704, 20),
  [0xf728, "Delete"],
  [0xf729, "Home"],
  [0xf72b, "End"],
  [0xf72c, "PageUp"],
  [0xf72d, "PageDown"],
]);

/** Menu glyphs, from Carbon's Menus.h. */
const GLYPH_CODES = new Map<number, string>([
  [0x02, "Tab"],
  [0x03, "Tab"],
  [0x04, "Enter"],
  [0x09, "Space"],
  [0x0a, "Delete"],
  [0x0b, "Enter"],
  [0x0c, "Enter"],
  [0x17, "Backspace"],
  [0x1b, "Escape"],
  [0x62, "PageUp"],
  [0x64, "ArrowLeft"],
  [0x65, "ArrowRight"],
  [0x66, "Home"],
  [0x68, "ArrowUp"],
  [0x69, "End"],
  [0x6a, "ArrowDown"],
  [0x6b, "PageDown"],
  ...functionKeys(0x6f, 12),
  ...functionKeys(0x87, 3, 13),
]);

/** Virtual key codes of keys without a character, from Carbon's Events.h. */
const VIRTUAL_CODES = new Map<number, string>([
  [0x24, "Enter"],
  [0x30, "Tab"],
  [0x31, "Space"],
  [0x33, "Backspace"],
  [0x35, "Escape"],
  [0x4c, "Enter"],
  [0x60, "F5"],
  [0x61, "F6"],
  [0x62, "F7"],
  [0x63, "F3"],
  [0x64, "F8"],
  [0x65, "F9"],
  [0x67, "F11"],
  [0x6d, "F10"],
  [0x6f, "F12"],
  [0x73, "Home"],
  [0x74, "PageUp"],
  [0x75, "Delete"],
  [0x76, "F4"],
  [0x77, "End"],
  [0x78, "F2"],
  [0x79, "PageDown"],
  [0x7a, "F1"],
  [0x7b, "ArrowLeft"],
  [0x7c, "ArrowRight"],
  [0x7d, "ArrowDown"],
  [0x7e, "ArrowUp"],
]);

const PUNCTUATION: Record<string, string> = {
  "`": "Backquote",
  "-": "Minus",
  "=": "Equal",
  "[": "BracketLeft",
  "]": "BracketRight",
  "\\": "Backslash",
  ";": "Semicolon",
  "'": "Quote",
  ",": "Comma",
  ".": "Period",
  "/": "Slash",
};

/** One group for each menu in the menu bar, without items that have no shortcut. */
export function menuGroups(items: MenuShortcut[]): Group[] {
  const groups = new Map<string, Group>();
  const seen = new Set<string>();
  items.forEach((item, i) => {
    const code = codeOf(item);
    const title = item.title.trim();
    if (code === undefined || title === "") return;

    const [menu = "", ...submenus] = item.path;
    const keys: Keys = { mods: modsOf(item.modifiers), code };
    const signature = JSON.stringify([item.path, title, keyLabels(keys)]);
    if (seen.has(signature)) return;
    seen.add(signature);

    let group = groups.get(menu);
    if (!group) groups.set(menu, (group = { id: `app-${groups.size}`, title: menu, items: [] }));
    const shortcut: Shortcut = {
      id: `app-item-${i}`,
      keys,
      title,
      description: submenus.join(" › "),
      keywords: [],
    };
    group.items.push(shortcut);
  });
  return [...groups.values()];
}

function modsOf(bits: number): Mod[] {
  const mods = MOD_BITS.filter(([, bit]) => bits & bit).map(([mod]) => mod);
  return bits & NO_COMMAND ? mods : [...mods, "cmd"];
}

function codeOf({ char, glyph, virtualKey }: MenuShortcut): string | undefined {
  return (
    (char ? codeOfChar(char) : undefined) ??
    GLYPH_CODES.get(glyph ?? 0) ??
    VIRTUAL_CODES.get(virtualKey ?? 0)
  );
}

function codeOfChar(char: string): string | undefined {
  const special = CHAR_CODES.get(char.codePointAt(0)!);
  if (special) return special;
  const upper = char.toUpperCase();
  if (/^[A-Z]$/.test(upper)) return `Key${upper}`;
  if (/^[0-9]$/.test(char)) return `Digit${char}`;
  if (PUNCTUATION[char]) return PUNCTUATION[char];
  // Something like "?" has no key of its own. `keyLabels` shows it as it is.
  return /^[^\p{C}\s]+$/u.test(char) ? char : undefined;
}
