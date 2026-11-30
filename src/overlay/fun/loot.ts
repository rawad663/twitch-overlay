import { CONFIG } from "@/config/config";
import { HUD_LANES } from "@/design/stage";

/**
 * `!loot` — a viewer "drops" an item label on the HUD, styled like Path of
 * Exile's own ground labels. Mostly junk, which is the joke; a mirror is the
 * one-in-two-hundred jackpot. All copy is author-written; the viewer's name is
 * the only chat-sourced string, and it is rendered as plain JSX text.
 */
export type Rarity = "normal" | "currency" | "magic" | "rare" | "unique" | "mirror";

export type LootRoll = {
  rarity: Rarity;
  /** the label's first line */
  name: string;
  /** rares and uniques show their base type underneath, like the game */
  base?: string;
};

export type LootDrop = LootRoll & {
  id: number;
  user: string;
  /** stage position of the label's top-left corner */
  x: number;
  y: number;
  ms: number;
};

/** Out of 200, so the mirror's 1 is exactly 0.5%. */
export const RARITY_WEIGHTS: readonly (readonly [Rarity, number])[] = [
  ["normal", 66],
  ["currency", 50],
  ["magic", 44],
  ["rare", 28],
  ["unique", 11],
  ["mirror", 1],
];

const BASES = [
  "Rusted Sword", "Leather Belt", "Iron Ring", "Plate Vest", "Driftwood Wand",
  "Crude Bow", "Simple Robe", "Wooden Buckler", "Twig Focus", "Rawhide Boots",
  "Goathide Gloves", "Coral Amulet", "Stone Hammer", "Linen Hood",
];

const JUNK = [
  ...BASES,
  "Slightly Damp Boots",
  "Half a Sandwich",
  "Someone Else's Flask",
  "Broken Portal Scroll",
  "Vendor Trash",
  "A Very Normal Stick",
];

const CURRENCY = [
  "Scroll of Wisdom", "Scroll of Wisdom", "Portal Scroll", "Orb of Transmutation",
  "Orb of Augmentation", "Orb of Alteration", "Chromatic Orb", "Regal Orb",
  "Chaos Orb", "Exalted Orb", "Divine Orb", "Gold (3)",
];

const MAGIC_PREFIX = [
  "Humming", "Glinting", "Sturdy", "Squeaky", "Buttery", "Haunted", "Snug", "Lukewarm",
];
const MAGIC_SUFFIX = [
  "of the Lurker", "of the Couch", "of Mild Inconvenience", "of Questionable Timing",
  "of the Backseat", "of One More Map", "of Chat", "of the Sloth",
];

const RARE_A = [
  "Doom", "Gale", "Rune", "Woe", "Storm", "Grim", "Moon", "Dusk", "Hate", "Pandemonium",
];
const RARE_B = [
  "Grasp", "Spiral", "Coil", "Bane", "Song", "Veil", "Knuckle", "Whorl", "Mark", "Shroud",
];

/** Made up — real uniques would read as a real drop and start a "did he get that?!" in chat. */
const UNIQUES: readonly (readonly [string, string])[] = [
  ["The Streamer's Regret", "Leather Belt"],
  ["Lurker's Embrace", "Simple Robe"],
  ["Chat's Favourite Mistake", "Iron Ring"],
  ["The Backseat Driver", "Rawhide Boots"],
  ["Last Portal Home", "Coral Amulet"],
  ["Moonlit Promise", "Twig Focus"],
  ["Six Hours Unslept", "Linen Hood"],
  ["Hydrate or Perish", "Goathide Gloves"],
];

const pick = <T>(xs: readonly T[], rand: () => number): T => xs[Math.floor(rand() * xs.length)]!;

export function rollRarity(rand: () => number = Math.random): Rarity {
  const total = RARITY_WEIGHTS.reduce((a, [, w]) => a + w, 0);
  let r = rand() * total;
  for (const [rarity, w] of RARITY_WEIGHTS) {
    if (r < w) return rarity;
    r -= w;
  }
  return "normal";
}

export function rollLoot(rand: () => number = Math.random): LootRoll {
  const rarity = rollRarity(rand);
  switch (rarity) {
    case "normal":
      return { rarity, name: pick(JUNK, rand) };
    case "currency":
      return { rarity, name: pick(CURRENCY, rand) };
    case "magic":
      return { rarity, name: `${pick(MAGIC_PREFIX, rand)} ${pick(BASES, rand)} ${pick(MAGIC_SUFFIX, rand)}` };
    case "rare":
      return { rarity, name: `${pick(RARE_A, rand)} ${pick(RARE_B, rand)}`, base: pick(BASES, rand) };
    case "unique": {
      const [name, base] = pick(UNIQUES, rand);
      return { rarity, name, base };
    }
    case "mirror":
      return { rarity, name: "Mirror of Kalandra" };
  }
}

/** The room a label needs, so a drop near the lane's edge still fits inside it. */
export const LOOT_LABEL = { w: 300, h: 70 } as const;

/** A spot inside the loot lane for one label. */
export function lootSpot(rand: () => number = Math.random): { x: number; y: number } {
  const [lx, ly, lw, lh] = HUD_LANES.loot;
  return {
    x: Math.round(lx + rand() * (lw - LOOT_LABEL.w)),
    y: Math.round(ly + rand() * (lh - LOOT_LABEL.h)),
  };
}

export function lootSeconds(r: Rarity): number {
  return r === "mirror" ? CONFIG.lootMirrorSeconds : CONFIG.lootSeconds;
}

/** What the dock tester and a mod see for a roll. */
export function describeLoot(l: LootRoll): string {
  return l.base ? `${l.rarity}: ${l.name} (${l.base})` : `${l.rarity}: ${l.name}`;
}
