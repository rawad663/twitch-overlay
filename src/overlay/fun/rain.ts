import { CONFIG } from "@/config/config";

/**
 * How many orbs `!rain [count]` asks for. Anything that isn't a whole number
 * gets the default rather than an error — `!rain lots` still rains. A number
 * is clamped into 1..rainMaxCount, so `!rain 9999` is a full storm, not a
 * frozen source.
 */
export function rainCount(word = ""): number {
  const w = word.trim();
  if (!/^\d+$/.test(w)) return CONFIG.rainDefault;
  return Math.max(1, Math.min(CONFIG.rainMaxCount, Number(w)));
}
