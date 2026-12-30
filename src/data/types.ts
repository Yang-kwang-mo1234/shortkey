export type Mod = "fn" | "ctrl" | "alt" | "shift" | "cmd";

/** `code`는 KeyboardEvent.code 값이다. */
export interface Keys {
  mods: Mod[];
  code: string;
}

export interface Shortcut {
  id: string;
  keys: Keys;
  title: string;
  description: string;
  keywords: string[];
}

export interface Group {
  id: string;
  title: string;
  note?: string;
  bundleId?: string;
  items: Shortcut[];
}

export interface ShortcutSet {
  id: "recommended" | "basic";
  title: string;
  groups: Group[];
}
