import basic from "./macos-basic.json";
import recommended from "./macos-recommended.json";
import type { ShortcutSet } from "./types";

export const sets: ShortcutSet[] = [recommended as ShortcutSet, basic as ShortcutSet];
