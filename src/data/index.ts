import basic from "./macos-basic.json";
import recommended from "./macos-recommended.json";
import type { ShortcutSet } from "./types";

// JSON imports widen literals to `string`, so the narrow types need a cast.
export const sets = [recommended, basic] as ShortcutSet[];
