import { CONFIG } from "@/config/config";
import { HUD_LANES, type Rect } from "@/design/stage";
import {
  BASES,
  CURRENCY,
  MOD_GROUPS,
  ODDITIES,
  RARE_A,
  RARE_B,
  UNIQUES,
  type Base,
  type ModGroup,
} from "./items";

/**
 * `!loot` — a viewer "drops" an item on the HUD, shown as a Path of Exile 2
 * tooltip: rarity header, properties, requirements, implicit, then the
 * prefixes and suffixes it rolled. The newest drop stays open; older ones fold
 * down to their header, which is the game's ground label. Mostly junk, which
 * is the joke; a mirror is the one-in-two-hundred jackpot.
 *
 * All copy is author-written (see items.ts); the viewer's name is the only
 * chat-sourced string, and it is rendered as plain JSX text.
 */
export type Rarity = "normal" | "currency" | "magic" | "rare" | "unique" | "mirror";

export type LootProp = { label: string; value: string; aug: boolean };
/** Unique mods carry no affix or tier — the game doesn't show them either. */
export type LootMod = { text: string; affix?: "prefix" | "suffix"; tier?: number };

export type LootRoll = {
  rarity: Rarity;
  /** the header's first line */
  name: string;
  /** rares and uniques show their base type underneath, like the game */
  base?: string;
  /** "Ring", "One Hand Sword" — absent on currency */
  cls?: string;
  props: readonly LootProp[];
  /** "Level 33, 52 Str" */
  req?: string;
  ilvl?: number;
  implicits: readonly string[];
  mods: readonly LootMod[];
  /** what a currency or oddity does */
  desc: readonly string[];
  flavour: readonly string[];
  corrupted: boolean;
};

/** What the chat handler needs — kept narrow so its tests can fake a roll. */
export type LootSummary = Pick<LootRoll, "rarity" | "name" | "base"> & { mods?: readonly LootMod[] };

export type LootDrop = LootRoll & {
  id: number;
  user: string;
  /** stage position of the tooltip's top-left corner */
  x: number;
  y: number;
  /** open height, so it never spills out of the lane */
  h: number;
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

/** Highest item level a drop can have. */
export const MAX_ILVL = 82;
/** Chance a magic, rare or unique drop comes out corrupted. */
export const CORRUPT_CHANCE = 0.07;
/** Chance a piece of gear has quality on it. */
export const QUALITY_CHANCE = 0.35;
/** A rare rolls this many mods, picked uniformly — so four or five is the usual. */
const RARE_MOD_COUNTS = [3, 4, 4, 5, 5, 6] as const;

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

/** Replaces each `{lo-hi}` with a roll in that range, keeping the range's decimals. */
export function fill(template: string, rand: () => number = Math.random): string {
  return template.replace(/\{(\d+(?:\.\d+)?)-(\d+(?:\.\d+)?)\}/g, (_, a: string, b: string) => {
    const dp = Math.max(a.split(".")[1]?.length ?? 0, b.split(".")[1]?.length ?? 0);
    const k = 10 ** dp;
    const lo = Math.round(Number(a) * k);
    const hi = Math.round(Number(b) * k);
    return ((lo + Math.floor(rand() * (hi - lo + 1))) / k).toFixed(dp);
  });
}

const fits = (g: ModGroup, base: Base, ilvl: number) =>
  g.tiers[0]![0] <= ilvl && g.tags.some((t) => base.tags.includes(t));

/** The groups this base can still roll on one side, at this item level. */
export function eligible(base: Base, ilvl: number, affix: "prefix" | "suffix", used: ReadonlySet<string>) {
  return MOD_GROUPS.filter((g) => g.affix === affix && !used.has(g.id) && fits(g, base, ilvl));
}

function weighted(groups: readonly ModGroup[], rand: () => number): ModGroup {
  const total = groups.reduce((a, g) => a + (g.weight ?? 10), 0);
  let r = rand() * total;
  for (const g of groups) {
    r -= g.weight ?? 10;
    if (r < 0) return g;
  }
  return groups[groups.length - 1]!;
}

type Rolled = LootMod & { name: string; ilvl: number; group: string; affix: "prefix" | "suffix"; tier: number };

function rollTier(g: ModGroup, ilvl: number, rand: () => number): Rolled {
  const open = g.tiers.filter(([min]) => min <= ilvl);
  const i = Math.floor(rand() * open.length);
  const [min, name, text] = open[i]!;
  // tiers are listed worst first; the game counts T1 as the best
  return { text: fill(text, rand), affix: g.affix, tier: g.tiers.length - i, name, ilvl: min, group: g.id };
}

function rollAffixes(base: Base, ilvl: number, want: { prefix: number; suffix: number } | number, rand: () => number) {
  const used = new Set<string>();
  const out: Rolled[] = [];
  const take = (affix: "prefix" | "suffix") => {
    const pool = eligible(base, ilvl, affix, used);
    if (!pool.length) return false;
    const m = rollTier(weighted(pool, rand), ilvl, rand);
    used.add(m.group);
    out.push(m);
    return true;
  };
  if (typeof want === "number") {
    // a rare: up to three of each side, sides chosen per mod
    for (let n = 0; n < want; n++) {
      const room = (["prefix", "suffix"] as const).filter(
        (a) => out.filter((m) => m.affix === a).length < 3 && eligible(base, ilvl, a, used).length > 0,
      );
      if (!room.length) break;
      take(pick(room, rand));
    }
  } else {
    if (want.prefix) take("prefix");
    if (want.suffix) take("suffix");
  }
  // the game lists prefixes above suffixes
  return out.sort((a, b) => (a.affix === b.affix ? 0 : a.affix === "prefix" ? -1 : 1));
}

function propsFor(defs: Base["props"], quality: number): LootProp[] {
  const q = (n: number) => Math.round(n * (1 + quality / 100));
  const out: LootProp[] = quality ? [{ label: "Quality", value: `+${quality}%`, aug: true }] : [];
  for (const [label, v, scales] of defs) {
    const aug = !!scales && quality > 0;
    const value =
      typeof v === "string" ? v : typeof v === "number" ? String(aug ? q(v) : v) : aug ? `${q(v[0])}-${q(v[1])}` : `${v[0]}-${v[1]}`;
    out.push({ label, value, aug });
  }
  return out;
}

function reqFor(base: Base, level: number): string | undefined {
  if (level <= 1 && !base.attr) return undefined;
  return base.attr ? `Level ${level}, ${Math.round(6 + level * 1.6)} ${base.attr}` : `Level ${level}`;
}

const blank = { props: [], implicits: [], mods: [], desc: [], flavour: [], corrupted: false } as const;

function gear(rarity: "normal" | "magic" | "rare", base: Base, rand: () => number): LootRoll {
  const ilvl = 1 + Math.floor(rand() * MAX_ILVL);
  const quality = rand() < QUALITY_CHANCE ? 1 + Math.floor(rand() * 20) : 0;
  const mods =
    rarity === "normal"
      ? []
      : rarity === "magic"
        ? rollAffixes(base, ilvl, ((r) => ({ prefix: r < 0.75 ? 1 : 0, suffix: r >= 0.25 ? 1 : 0 }))(rand()), rand)
        : rollAffixes(base, ilvl, pick(RARE_MOD_COUNTS, rand), rand);
  // the best mod drags the requirement up, the way a high roll does in game
  const level = Math.max(base.level, ...mods.map((m) => Math.floor(m.ilvl * 0.8)));
  const pre = mods.find((m) => m.affix === "prefix");
  const suf = mods.find((m) => m.affix === "suffix");
  return {
    ...blank,
    rarity,
    name:
      rarity === "rare"
        ? `${pick(RARE_A, rand)} ${pick(RARE_B, rand)}`
        : [pre?.name, base.name, suf?.name].filter(Boolean).join(" "),
    base: rarity === "rare" ? base.name : undefined,
    cls: base.cls,
    props: propsFor(base.props, quality),
    req: reqFor(base, level),
    ilvl,
    implicits: base.implicit ? [fill(base.implicit, rand)] : [],
    mods: mods.map(({ text, affix, tier }) => ({ text, affix, tier })),
    corrupted: rarity !== "normal" && rand() < CORRUPT_CHANCE,
  };
}

export function rollLoot(rand: () => number = Math.random): LootRoll {
  const rarity = rollRarity(rand);
  switch (rarity) {
    case "normal": {
      // roughly a third of the junk isn't gear at all
      const i = Math.floor(rand() * (BASES.length + ODDITIES.length));
      const odd = ODDITIES[i - BASES.length];
      if (!odd) return gear("normal", BASES[i]!, rand);
      return { ...blank, rarity, name: odd.name, cls: odd.cls, props: propsFor(odd.props, 0), desc: odd.desc };
    }
    case "currency": {
      const [name, stack, what] = pick(CURRENCY, rand);
      const n = 1 + Math.floor(rand() * Math.min(3, stack));
      return { ...blank, rarity, name, props: [{ label: "Stack Size", value: `${n}/${stack}`, aug: false }], desc: [what] };
    }
    case "magic":
    case "rare":
      return gear(rarity, pick(BASES, rand), rand);
    case "unique": {
      const u = pick(UNIQUES, rand);
      const base = BASES.find((b) => b.name === u.base)!;
      const quality = rand() < QUALITY_CHANCE ? 1 + Math.floor(rand() * 20) : 0;
      return {
        ...blank,
        rarity,
        name: u.name,
        base: u.base,
        cls: base.cls,
        props: propsFor(base.props, quality),
        req: reqFor(base, u.level),
        ilvl: u.level + Math.floor(rand() * (MAX_ILVL - u.level + 1)),
        implicits: base.implicit ? [fill(base.implicit, rand)] : [],
        mods: u.mods.map((t) => ({ text: fill(t, rand) })),
        flavour: u.flavour,
        corrupted: rand() < CORRUPT_CHANCE,
      };
    }
    case "mirror":
      return {
        ...blank,
        rarity,
        name: "Mirror of Kalandra",
        props: [{ label: "Stack Size", value: "1/10", aug: false }],
        desc: ["Makes a perfect copy of an item", "Chat will talk about this for weeks"],
      };
  }
}

/* ── the tooltip's shape ──
   One description of the lines drives both the render and the height sum, so
   the box the spot picker reserves is the box that gets drawn. */

export type TipLine =
  | { k: "cls"; text: string }
  | { k: "prop"; label: string; value: string; aug: boolean }
  | { k: "implicit"; text: string }
  | { k: "mod"; text: string; tag?: string }
  | { k: "desc"; text: string }
  | { k: "flavour"; text: string }
  | { k: "corrupted" };

export function tipSections(r: LootRoll): TipLine[][] {
  const props: TipLine[] = [
    ...(r.cls ? [{ k: "cls", text: r.cls } as const] : []),
    ...r.props.map((p) => ({ k: "prop", ...p }) as const),
  ];
  const reqs: TipLine[] = [
    ...(r.req ? [{ k: "prop", label: "Requires", value: r.req, aug: false } as const] : []),
    ...(r.ilvl ? [{ k: "prop", label: "Item Level", value: String(r.ilvl), aug: false } as const] : []),
  ];
  return [
    props,
    reqs,
    r.implicits.map((text) => ({ k: "implicit", text }) as const),
    r.mods.map((m) => ({ k: "mod", text: m.text, tag: m.affix ? `${m.affix} T${m.tier}` : undefined }) as const),
    r.desc.map((text) => ({ k: "desc", text }) as const),
    r.flavour.map((text) => ({ k: "flavour", text }) as const),
    r.corrupted ? [{ k: "corrupted" } as const] : [],
  ].filter((s) => s.length > 0);
}

/** Pixel sizes the CSS reads back as custom properties (LootLayer sets them). */
export const TIP = {
  w: 400,
  headLine: 24,
  headPad: 10,
  line: 20,
  bodyPad: 8,
  sep: 13,
  who: 22,
} as const;

export const headLines = (r: Pick<LootRoll, "base">) => (r.base ? 2 : 1);

/** Folded: the header alone, as a ground label, plus the "dropped by" line. */
export function labelHeight(r: Pick<LootRoll, "base">): number {
  return TIP.headPad + headLines(r) * TIP.headLine + TIP.who;
}

/** Open: the whole tooltip. */
export function tipHeight(r: LootRoll): number {
  const sections = tipSections(r);
  const lines = sections.reduce((a, s) => a + s.length, 0);
  const body = sections.length ? TIP.bodyPad * 2 + lines * TIP.line + (sections.length - 1) * TIP.sep : 0;
  return labelHeight(r) + body;
}

const overlap = (a: Rect, b: Rect) =>
  Math.max(0, Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0])) *
  Math.max(0, Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1]));

/**
 * A spot inside a loot lane (the HUD's, or the away scene's) for a tooltip `h` tall. Tries a few random ones,
 * plus just above and just below each label already down — a tall tooltip
 * rarely finds a gap by chance — and keeps the one that covers least.
 */
export function lootSpot(
  h: number,
  taken: readonly Rect[] = [],
  rand: () => number = Math.random,
  lane: Rect = HUD_LANES.loot,
): { x: number; y: number } {
  const [lx, ly, lw, lh] = lane;
  const room = Math.max(0, lh - h);
  const clampY = (y: number) => Math.round(Math.min(ly + room, Math.max(ly, y)));
  const randX = () => Math.round(lx + rand() * (lw - TIP.w));
  const tries = [
    ...Array.from({ length: 8 }, () => ({ x: randX(), y: clampY(ly + rand() * room) })),
    ...taken.flatMap((r) => [
      { x: randX(), y: clampY(r[1] + r[3] + 6) },
      { x: randX(), y: clampY(r[1] - h - 6) },
    ]),
  ];
  let best = tries[0]!;
  let bestHit = Infinity;
  for (const t of tries) {
    const hit = taken.reduce((a, r) => a + overlap([t.x, t.y, TIP.w, h], r), 0);
    if (hit < bestHit) {
      best = t;
      bestHit = hit;
    }
  }
  return best;
}

/** Longer for the drops worth reading; a mirror lingers longest. */
export function lootSeconds(r: Rarity): number {
  if (r === "mirror") return CONFIG.lootMirrorSeconds;
  if (r === "rare" || r === "unique") return CONFIG.lootRareSeconds;
  return CONFIG.lootSeconds;
}

/** What the dock tester and a mod see for a roll. */
export function describeLoot(l: LootSummary): string {
  const head = l.base ? `${l.rarity}: ${l.name} (${l.base})` : `${l.rarity}: ${l.name}`;
  const n = l.mods?.length ?? 0;
  return n ? `${head} · ${n} mod${n === 1 ? "" : "s"}` : head;
}
