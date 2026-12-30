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
  alt: ["option", "alt"],
  shift: ["shift"],
  cmd: ["command", "cmd"],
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

function matches(item: Shortcut, query: string): boolean {
  return [
    item.title,
    item.description,
    ...item.keywords,
    keyLabels(item.keys).join(""),
    ...item.keys.mods.flatMap((m) => MOD_NAMES[m]),
  ].some((text) => toJamo(text).includes(query));
}

export function searchGroups(sets: ShortcutSet[], query: string): Group[] {
  const wanted = toJamo(query);
  return sets
    .flatMap((s) => s.groups)
    .map((g) => ({ ...g, items: g.items.filter((i) => matches(i, wanted)) }))
    .filter((g) => g.items.length > 0);
}
