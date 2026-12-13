import { CONFIG } from "@/config/config";

const isCount = (word: string) => /^\d+$/.test(word);

/**
 * How many a `[count]` word asks for. Anything that isn't a whole number gets
 * the default rather than an error — `!rain lots` still rains. A number is
 * clamped into 1..max, so `!rain 9999` is a full storm, not a frozen source.
 */
function countFrom(word: string, fallback: number, max: number): number {
  const w = word.trim();
  if (!isCount(w)) return fallback;
  return Math.max(1, Math.min(max, Number(w)));
}

export function rainCount(word = ""): number {
  return countFrom(word, CONFIG.rainDefault, CONFIG.rainMaxCount);
}

/**
 * `!balloons [theme] [count]`, in either order: the first whole number is the
 * count and the first other word is the theme, so `!balloons 30`,
 * `!balloons spooky 30` and `!balloons 30 spooky` all read the way they look.
 */
export function balloonArgs(words: readonly string[]): { theme: string; count: number } {
  return {
    theme: words.find((w) => w && !isCount(w)) ?? "",
    count: countFrom(words.find(isCount) ?? "", CONFIG.balloonsDefault, CONFIG.balloonsMaxCount),
  };
}
