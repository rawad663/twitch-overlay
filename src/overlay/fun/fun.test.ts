import { describe, expect, it } from "vitest";
import { CONFIG } from "@/config/config";
import { AWAY_LOOT, AWAY_ZONES, HUD_LANES, POE_ZONES, type Rect } from "@/design/stage";
import { BURST_THEMES, burst, themeFor } from "./bursts";
import { BASES, MOD_GROUPS, UNIQUES } from "./items";
import { balloonArgs, rainCount } from "./count";
import {
  MAX_ILVL,
  RARITY_WEIGHTS,
  TIP,
  describeLoot,
  fill,
  labelHeight,
  lootSpot,
  rollLoot,
  rollRarity,
  tipHeight,
  tipSections,
  type LootRoll,
} from "./loot";

/** A repeatable rand() for sweeping thousands of rolls. */
const seeded = (seed: number) => () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32;

/** A rand() that returns these values in turn, then repeats the last. */
const seq = (...xs: number[]) => {
  let i = 0;
  return () => xs[Math.min(i++, xs.length - 1)]!;
};

const overlaps = (a: Rect, b: Rect) =>
  a[0] < b[0] + b[2] && b[0] < a[0] + a[2] && a[1] < b[1] + b[3] && b[1] < a[1] + a[3];

describe("!balloons bursts", () => {
  it("matches a theme by name or prefix, any case", () => {
    expect(themeFor("Spooky")).toBe("spooky");
    expect(themeFor("spo")).toBe("spooky");
    expect(themeFor("ani")).toBe("animals");
  });

  it("ignores words too short or unknown — those get a random theme", () => {
    expect(themeFor("")).toBeNull();
    expect(themeFor("sp")).toBeNull();
    expect(themeFor("tacos")).toBeNull();
    expect(burst("tacos", 1, () => 0).theme).toBe(Object.keys(BURST_THEMES)[0]);
  });

  it("draws every glyph from the chosen theme, as emoji", () => {
    const b = burst("food", 40);
    expect(b.glyphs).toHaveLength(40);
    for (const g of b.glyphs) {
      expect(g.kind).toBe("emoji");
      expect(BURST_THEMES.food).toContain(g.kind === "emoji" ? g.text : "");
    }
  });
});

describe("!loot", () => {
  const LANE_H = HUD_LANES.loot[3];
  const rolls: LootRoll[] = (() => {
    const rand = seeded(663);
    return Array.from({ length: 6000 }, () => rollLoot(rand));
  })();
  const of = (r: LootRoll["rarity"]) => rolls.filter((x) => x.rarity === r);

  /** The group and tier a rolled line came from, found by its template's shape. */
  const source = (text: string) => {
    for (const g of MOD_GROUPS) {
      for (const t of g.tiers) {
        const re = new RegExp(`^${t[2].replace(/[.*+?^$()|[\]\\]/g, "\\$&").replace(/\{[^}]+\}/g, "[\\d.]+")}$`);
        if (re.test(text)) return g;
      }
    }
    return null;
  };

  it("makes the mirror exactly 1 in 200", () => {
    const total = RARITY_WEIGHTS.reduce((a, [, w]) => a + w, 0);
    expect(total).toBe(200);
    expect(RARITY_WEIGHTS.find(([r]) => r === "mirror")?.[1]).toBe(1);
  });

  it("maps the roll onto the weights", () => {
    expect(rollRarity(() => 0)).toBe("normal");
    expect(rollRarity(() => 0.9999)).toBe("mirror");
    expect(rollRarity(() => 0.994)).toBe("unique");
  });

  it("fills value ranges, keeping their decimals", () => {
    expect(fill("+{10-19} to maximum Life", () => 0)).toBe("+10 to maximum Life");
    expect(fill("+{10-19} to maximum Life", () => 0.9999)).toBe("+19 to maximum Life");
    expect(fill("Adds {1-2} to {3-5}", () => 0.5)).toBe("Adds 2 to 4");
    expect(fill("+{1.0-1.5}% crit", () => 0)).toBe("+1.0% crit");
    expect(fill("+{1.0-1.5}% crit", () => 0.9999)).toBe("+1.5% crit");
  });

  it("gives rares and uniques a base line, and nothing else", () => {
    // first rand() picks the rarity, the rest roll the item
    expect(rollLoot(seq(0.85, 0)).base).toBeTruthy(); // rare
    expect(rollLoot(seq(0.98, 0))).toMatchObject({ rarity: "unique", name: "The Streamer's Regret", base: "Leather Belt" });
    expect(rollLoot(seq(0, 0)).base).toBeUndefined();
    expect(rollLoot(seq(0.9999))).toMatchObject({ rarity: "mirror", name: "Mirror of Kalandra", mods: [] });
  });

  it("rolls magic items with at most one prefix and one suffix, named after them", () => {
    for (const r of of("magic")) {
      const pre = r.mods.filter((m) => m.affix === "prefix");
      const suf = r.mods.filter((m) => m.affix === "suffix");
      expect(r.mods.length).toBeGreaterThanOrEqual(1);
      expect(pre.length).toBeLessThanOrEqual(1);
      expect(suf.length).toBeLessThanOrEqual(1);
      expect(BASES.some((b) => r.name.includes(b.name)), r.name).toBe(true);
      const affixNames = r.mods.map((m) => source(m.text)!.tiers[source(m.text)!.tiers.length - m.tier!]![1]);
      for (const n of affixNames) expect(r.name).toContain(n);
    }
  });

  it("rolls rares with three to six mods, at most three a side, never the same group twice", () => {
    const counts = new Set<number>();
    for (const r of of("rare")) {
      counts.add(r.mods.length);
      expect(r.mods.length).toBeGreaterThanOrEqual(3);
      expect(r.mods.length).toBeLessThanOrEqual(6);
      expect(r.mods.filter((m) => m.affix === "prefix").length).toBeLessThanOrEqual(3);
      expect(r.mods.filter((m) => m.affix === "suffix").length).toBeLessThanOrEqual(3);
      const groups = r.mods.map((m) => source(m.text)?.id);
      expect(new Set(groups).size).toBe(groups.length);
      // prefixes are listed first, as in game
      const sides = r.mods.map((m) => m.affix);
      expect(sides).toEqual([...sides].sort((a, b) => (a === b ? 0 : a === "prefix" ? -1 : 1)));
    }
    expect([...counts].sort()).toEqual([3, 4, 5, 6]);
  });

  it("never rolls a tier the item level can't reach, and fits mods to the base", () => {
    for (const r of [...of("magic"), ...of("rare")]) {
      const base = BASES.find((b) => b.name === (r.base ?? BASES.find((x) => r.name.includes(x.name))!.name))!;
      for (const m of r.mods) {
        const g = source(m.text);
        expect(g, m.text).toBeTruthy();
        expect(g!.affix).toBe(m.affix);
        expect(g!.tags.some((t) => base.tags.includes(t)), `${m.text} on ${base.name}`).toBe(true);
        expect(g!.tiers[g!.tiers.length - m.tier!]![0]).toBeLessThanOrEqual(r.ilvl!);
      }
      expect(r.ilvl).toBeGreaterThanOrEqual(1);
      expect(r.ilvl).toBeLessThanOrEqual(MAX_ILVL);
    }
  });

  it("points every unique at a real base", () => {
    for (const u of UNIQUES) expect(BASES.map((b) => b.name)).toContain(u.base);
  });

  it("keeps every line short enough for one tooltip row", () => {
    for (const r of rolls) {
      // a magic name is prefix + base + suffix; "Apprentice's Driftwood Wand of the Backseat" is the longest
      expect(r.name.length, r.name).toBeLessThanOrEqual(44);
      for (const s of tipSections(r)) {
        for (const l of s) {
          const text = "text" in l ? l.text : "value" in l ? `${l.label}: ${l.value}` : "";
          expect(text.length, text).toBeLessThanOrEqual(40);
        }
      }
    }
  });

  it("fits the tallest tooltip in its lane, and folds every drop shorter", () => {
    const tallest = Math.max(...rolls.map(tipHeight));
    expect(tallest).toBeLessThanOrEqual(LANE_H);
    for (const r of rolls) expect(labelHeight(r)).toBeLessThanOrEqual(tipHeight(r));
  });

  it("lands every tooltip inside its lane", () => {
    const [lx, ly, lw, lh] = HUD_LANES.loot;
    for (const h of [80, 300, lh]) {
      for (const r of [0, 0.5, 0.9999]) {
        const { x, y } = lootSpot(h, [], () => r);
        expect(x).toBeGreaterThanOrEqual(lx);
        expect(y).toBeGreaterThanOrEqual(ly);
        expect(x + TIP.w).toBeLessThanOrEqual(lx + lw);
        expect(y + h).toBeLessThanOrEqual(ly + lh);
      }
    }
  });

  it("keeps the away scene's drops in its own lane, off its banner when there is room", () => {
    const [lx, ly, lw, lh] = AWAY_LOOT;
    for (const r of [0, 0.5, 0.9999]) {
      const { x, y } = lootSpot(200, [], () => r, AWAY_LOOT);
      expect(x).toBeGreaterThanOrEqual(lx);
      expect(y).toBeGreaterThanOrEqual(ly);
      expect(x + TIP.w).toBeLessThanOrEqual(lx + lw);
      expect(y + 200).toBeLessThanOrEqual(ly + lh);
    }
    for (let seed = 1; seed < 30; seed++) {
      const { x, y } = lootSpot(200, [HUD_LANES.banner], seeded(seed), AWAY_LOOT);
      expect(overlaps([x, y, TIP.w, 200], HUD_LANES.banner)).toBe(false);
    }
  });

  it("keeps the away loot lane clear of the away scene's own blocks", () => {
    for (const z of AWAY_ZONES) expect(overlaps(AWAY_LOOT, z.rect), z.label).toBe(false);
  });

  it("drops beside what's already on the ground when there is room", () => {
    const [lx, ly] = HUD_LANES.loot;
    const label: Rect = [lx, ly, TIP.w, 60];
    for (let seed = 1; seed < 30; seed++) {
      const { x, y } = lootSpot(200, [label], seeded(seed));
      expect(overlaps([x, y, TIP.w, 200], label)).toBe(false);
    }
  });

  it("summarises a roll for the dock tester", () => {
    expect(describeLoot({ rarity: "normal", name: "Rusted Sword" })).toBe("normal: Rusted Sword");
    expect(describeLoot({ rarity: "rare", name: "Doom Grasp", base: "Iron Ring", mods: [{ text: "a" }, { text: "b" }] })).toBe(
      "rare: Doom Grasp (Iron Ring) · 2 mods",
    );
  });

  it("keeps its lane clear of PoE's UI and every other HUD lane", () => {
    const lane = HUD_LANES.loot;
    for (const z of POE_ZONES) expect(overlaps(lane, z.rect), z.label).toBe(false);
    for (const [k, r] of Object.entries(HUD_LANES)) {
      if (k !== "loot") expect(overlaps(lane, r), k).toBe(false);
    }
  });
});

describe("!balloons arguments", () => {
  it("takes the default count and no theme when bare or not a number", () => {
    expect(balloonArgs([])).toEqual({ theme: "", count: CONFIG.balloonsDefault });
    expect(balloonArgs([""])).toEqual({ theme: "", count: CONFIG.balloonsDefault });
    expect(balloonArgs(["-5"]).count).toBe(CONFIG.balloonsDefault);
  });

  it("reads theme and count in either order", () => {
    expect(balloonArgs(["30"])).toEqual({ theme: "", count: 30 });
    expect(balloonArgs(["spooky", "30"])).toEqual({ theme: "spooky", count: 30 });
    expect(balloonArgs(["30", "spooky"])).toEqual({ theme: "spooky", count: 30 });
  });

  it("clamps to 1..balloonsMaxCount", () => {
    expect(balloonArgs(["0"]).count).toBe(1);
    expect(balloonArgs(["9999"]).count).toBe(CONFIG.balloonsMaxCount);
  });
});

describe("!rain count", () => {
  it("takes the default for no word or a non-number", () => {
    expect(rainCount()).toBe(CONFIG.rainDefault);
    expect(rainCount("lots")).toBe(CONFIG.rainDefault);
    expect(rainCount("-5")).toBe(CONFIG.rainDefault);
    expect(rainCount("2.5")).toBe(CONFIG.rainDefault);
  });

  it("takes a whole number, clamped to 1..rainMaxCount", () => {
    expect(rainCount("25")).toBe(25);
    expect(rainCount("0")).toBe(1);
    expect(rainCount("9999")).toBe(CONFIG.rainMaxCount);
  });
});
