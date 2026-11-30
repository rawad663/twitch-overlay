import { CONFIG } from "@/config/config";
import type { BalloonGlyph } from "../chat/emotes";

/**
 * `!balloons [theme]` — a themed handful of emoji. Author-written only: the
 * viewer picks a theme by name, never the glyphs, so nothing a chatter types
 * reaches the balloon canvas through this path (their own emoji already float
 * through the normal chat path).
 */
export const BURST_THEMES: Record<string, readonly string[]> = {
  party: ["🎉", "🎊", "🥳", "🎈", "✨", "🍾", "🪩"],
  cozy: ["🌙", "⭐", "💜", "✨", "☕", "🕯️", "🌌"],
  spooky: ["👻", "🎃", "🦇", "💀", "🕸️", "🕷️", "🌑"],
  food: ["🍕", "🌮", "🍩", "🍜", "🍣", "🧇", "🍟"],
  loot: ["💎", "🪙", "⚔️", "🛡️", "💰", "📜", "🔮"],
  hype: ["🔥", "⚡", "💥", "🚀", "😤", "💯", "🏆"],
  love: ["💜", "💖", "🥰", "😍", "💘", "🌹", "🫶"],
  animals: ["🐸", "🦊", "🐧", "🦉", "🐙", "🦖", "🐢"],
};

const THEMES = Object.keys(BURST_THEMES);

/** The theme a word asks for, or null — `!balloons Spooky` and `!balloons spook` both land. */
export function themeFor(word: string): string | null {
  const w = word.trim().toLowerCase();
  if (w.length < 3) return null;
  return THEMES.find((t) => t === w || t.startsWith(w)) ?? null;
}

/**
 * One burst: a theme (asked for, or random) and that many glyphs drawn from
 * it with repeats, so two bursts of the same theme still look different.
 */
export function burst(word = "", rand: () => number = Math.random): { theme: string; glyphs: BalloonGlyph[] } {
  const theme = themeFor(word) ?? THEMES[Math.floor(rand() * THEMES.length)]!;
  const pool = BURST_THEMES[theme]!;
  const n = Math.min(CONFIG.balloonsBurst, CONFIG.balloonPerMessage);
  const glyphs: BalloonGlyph[] = [];
  for (let i = 0; i < n; i++) {
    glyphs.push({ kind: "emoji", text: pool[Math.floor(rand() * pool.length)]! });
  }
  return { theme, glyphs };
}
