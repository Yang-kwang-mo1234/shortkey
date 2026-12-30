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
  alt: ["option", "alt"],
  ctrl: ["control", "ctrl"],
  shift: ["shift"],
  fn: ["fn"],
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
  return sets
    .flatMap((set) => set.groups)
    .map((group) => ({ ...group, items: group.items.filter((item) => matches(item, needle)) }))
    .filter((group) => group.items.length > 0);
}

function matches(item: Shortcut, needle: string): boolean {
  return [
    item.title,
    item.description,
    ...item.keywords,
    keyLabels(item.keys).join(""),
    ...item.keys.mods.flatMap((mod) => MOD_NAMES[mod]),
  ].some((text) => toJamo(text).includes(needle));
}
