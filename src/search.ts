import type { Group, Mod, Shortcut, ShortcutSet } from "./data/types";
import { keyLabels } from "./keys";

const INITIALS = [..."ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ"];
const VOWELS = [..."ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ"];
const FINALS = ["", ..."ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ"];

const COMPOUNDS: Record<string, string> = {
  ㄳ: "ㄱㅅ", ㄵ: "ㄴㅈ", ㄶ: "ㄴㅎ", ㄺ: "ㄹㄱ", ㄻ: "ㄹㅁ", ㄼ: "ㄹㅂ",
  ㄽ: "ㄹㅅ", ㄾ: "ㄹㅌ", ㄿ: "ㄹㅍ", ㅀ: "ㄹㅎ", ㅄ: "ㅂㅅ",
  ㅘ: "ㅗㅏ", ㅙ: "ㅗㅐ", ㅚ: "ㅗㅣ", ㅝ: "ㅜㅓ", ㅞ: "ㅜㅔ", ㅟ: "ㅜㅣ", ㅢ: "ㅡㅣ",
};

const MOD_NAMES: Record<Mod, string[]> = {
  fn: ["fn"],
  ctrl: ["control", "ctrl"],
  alt: ["option", "opt", "alt"],
  shift: ["shift"],
  cmd: ["command", "cmd"],
};

const MOD_SYMBOLS: Record<string, Mod> = { "⌃": "ctrl", "⌥": "alt", "⇧": "shift", "⌘": "cmd" };

/** 화면에 보이는 기호 말고도 찾을 수 있는 키 이름 */
const KEY_NAMES: Record<string, string[]> = {
  ArrowLeft: ["left"],
  ArrowRight: ["right"],
  ArrowUp: ["up"],
  ArrowDown: ["down"],
  Backspace: ["delete", "backspace"],
  Escape: ["escape"],
};

/** 한글을 입력 순서대로 낱자로 푼다. 조합 중인 글자도 완성된 글자의 앞부분과 맞는다. */
export function toJamo(text: string): string {
  return text
    .normalize("NFC")
    .toLowerCase()
    .replace(/\s+/g, "")
    .replace(/[가-힣]/g, (ch) => {
      const n = ch.charCodeAt(0) - 0xac00;
      return INITIALS[Math.floor(n / 588)] + VOWELS[Math.floor((n % 588) / 28)] + FINALS[n % 28];
    })
    .replace(/[ㄱ-ㅣ]/g, (ch) => COMPOUNDS[ch] ?? ch);
}

interface Combo {
  mods: Mod[];
  key?: string;
}

function toMod(name: string): Mod | undefined {
  return (Object.keys(MOD_NAMES) as Mod[]).find((m) => MOD_NAMES[m].includes(name));
}

/** "cmd c", "⌘⇧4"처럼 조합 키가 들어 있는 검색어를 읽는다. 키 조합이 아니면 null. */
function parseCombo(query: string): Combo | null {
  const words = query
    .toLowerCase()
    .replace(/[⌃⌥⇧⌘]/g, (s) => ` ${MOD_SYMBOLS[s]} `)
    .split(/[\s+]+/)
    .filter(Boolean);
  const mods = words.map(toMod).filter((m) => m !== undefined);
  const others = words.filter((w) => !toMod(w));
  if (mods.length === 0 || others.length > 1) return null;
  return { mods, key: others[0] };
}

function matchesCombo({ keys }: Shortcut, { mods, key }: Combo): boolean {
  if (!mods.every((m) => keys.mods.includes(m))) return false;
  if (key === undefined) return true;
  const label = keyLabels({ mods: [], code: keys.code })[0].toLowerCase();
  // 한 글자는 정확히, 두 글자부터는 입력하는 중에도 찾도록 앞부분만 맞아도 된다.
  return [label, ...(KEY_NAMES[keys.code] ?? [])].some((name) =>
    key.length === 1 ? name === key : name.startsWith(key),
  );
}

function matchesText(item: Shortcut, query: string): boolean {
  return [
    item.title,
    item.description,
    ...item.keywords,
    keyLabels(item.keys).join(""),
    ...item.keys.mods.flatMap((m) => MOD_NAMES[m]),
  ].some((text) => toJamo(text).includes(query));
}

export function searchGroups(sets: ShortcutSet[], query: string): Group[] {
  const text = toJamo(query);
  const combo = parseCombo(query);
  const matches = (i: Shortcut) =>
    matchesText(i, text) || (combo !== null && matchesCombo(i, combo));
  return sets
    .flatMap((s) => s.groups)
    .map((g) => ({ ...g, items: g.items.filter(matches) }))
    .filter((g) => g.items.length > 0);
}
