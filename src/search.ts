import type { Group, Mod, Shortcut, ShortcutSet } from "./data/types";
import { keyLabels } from "./keys";

const INITIALS = [..."ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ"];
const VOWELS = [..."ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ"];
const FINALS = ["", ..."ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ"];

/** Letters typed with two key presses. */
const COMPOUNDS: Record<string, string> = {
  ㄳ: "ㄱㅅ", ㄵ: "ㄴㅈ", ㄶ: "ㄴㅎ", ㄺ: "ㄹㄱ", ㄻ: "ㄹㅁ", ㄼ: "ㄹㅂ",
  ㄽ: "ㄹㅅ", ㄾ: "ㄹㅌ", ㄿ: "ㄹㅍ", ㅀ: "ㄹㅎ", ㅄ: "ㅂㅅ",
  ㅘ: "ㅗㅏ", ㅙ: "ㅗㅐ", ㅚ: "ㅗㅣ", ㅝ: "ㅜㅓ", ㅞ: "ㅜㅔ", ㅟ: "ㅜㅣ", ㅢ: "ㅡㅣ",
};

const MOD_NAMES: Record<Mod, string[]> = {
  cmd: ["command", "cmd"],
  alt: ["option", "opt", "alt"],
  ctrl: ["control", "ctrl"],
  shift: ["shift"],
  fn: ["fn"],
};

const MOD_SYMBOLS: Record<string, Mod> = { "⌃": "ctrl", "⌥": "alt", "⇧": "shift", "⌘": "cmd" };

/** Names to find a key by, besides its label. */
const KEY_NAMES: Record<string, string[]> = {
  ArrowLeft: ["left"],
  ArrowRight: ["right"],
  ArrowUp: ["up"],
  ArrowDown: ["down"],
  Backspace: ["delete", "backspace"],
  Escape: ["escape"],
};

/**
 * Lowercases, drops spaces and splits Hangul into the letters as typed. A
 * half-composed syllable then still matches: `스클` is the start of `스크린샷`.
 */
export function toJamo(text: string): string {
  return text
    .normalize("NFC")
    .toLowerCase()
    .replace(/\s+/g, "")
    .replace(/[가-힣]/g, (syllable) => {
      const n = syllable.charCodeAt(0) - 0xac00;
      return INITIALS[Math.floor(n / 588)] + VOWELS[Math.floor((n % 588) / 28)] + FINALS[n % 28];
    })
    .replace(/[ㄱ-ㅣ]/g, (letter) => COMPOUNDS[letter] ?? letter);
}

/** Matching shortcuts from every set, in set order, without empty groups. */
export function searchGroups(sets: ShortcutSet[], query: string): Group[] {
  const needle = toJamo(query);
  const combo = parseCombo(query);
  const matches = (item: Shortcut) =>
    matchesText(item, needle) || (combo !== null && matchesCombo(item, combo));
  return sets
    .flatMap((set) => set.groups)
    .map((group) => ({ ...group, items: group.items.filter(matches) }))
    .filter((group) => group.items.length > 0);
}

function matchesText(item: Shortcut, needle: string): boolean {
  return [
    item.title,
    item.description,
    ...item.keywords,
    keyLabels(item.keys).join(""),
    ...item.keys.mods.flatMap((mod) => MOD_NAMES[mod]),
  ].some((text) => toJamo(text).includes(needle));
}

interface Combo {
  mods: Mod[];
  key?: string;
}

/** Reads a query like "cmd c" or "⌘⇧4", in any order. `null` if it is not a key combination. */
function parseCombo(query: string): Combo | null {
  const words = query
    .toLowerCase()
    .replace(/[⌃⌥⇧⌘]/g, (symbol) => ` ${MOD_SYMBOLS[symbol]} `)
    .split(/[\s+]+/)
    .filter(Boolean);
  const mods = words.map(toMod).filter((mod) => mod !== undefined);
  const others = words.filter((word) => !toMod(word));
  if (mods.length === 0 || others.length > 1) return null;
  return { mods, key: others[0] };
}

function toMod(name: string): Mod | undefined {
  return (Object.keys(MOD_NAMES) as Mod[]).find((mod) => MOD_NAMES[mod].includes(name));
}

function matchesCombo({ keys }: Shortcut, { mods, key }: Combo): boolean {
  if (!mods.every((mod) => keys.mods.includes(mod))) return false;
  if (key === undefined) return true;
  const label = keyLabels({ mods: [], code: keys.code })[0].toLowerCase();
  // One letter has to be the key itself. Longer names also match while being typed.
  return [label, ...(KEY_NAMES[keys.code] ?? [])].some((name) =>
    key.length === 1 ? name === key : name.startsWith(key),
  );
}
