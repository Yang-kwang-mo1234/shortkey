export type Mod = "fn" | "ctrl" | "alt" | "shift" | "cmd";

export interface Keys {
  mods: Mod[];
  /** A `KeyboardEvent.code` value. */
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
  /** Set when the shortcuts only work in this app. */
  bundleId?: string;
  items: Shortcut[];
}

export interface ShortcutSet {
  id: "app" | "recommended" | "basic";
  title: string;
  groups: Group[];
}
