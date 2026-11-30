import { describe, expect, it } from "vitest";
import { CONFIG } from "@/config/config";
import { HUD_LANES, POE_ZONES, type Rect } from "@/design/stage";
import { BURST_THEMES, burst, themeFor } from "./bursts";
import { LOOT_LABEL, RARITY_WEIGHTS, lootSpot, rollLoot, rollRarity } from "./loot";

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
    expect(burst("tacos", () => 0).theme).toBe(Object.keys(BURST_THEMES)[0]);
  });

  it("draws every glyph from the chosen theme, as emoji", () => {
    const b = burst("food");
    expect(b.glyphs).toHaveLength(Math.min(CONFIG.balloonsBurst, CONFIG.balloonPerMessage));
    for (const g of b.glyphs) {
      expect(g.kind).toBe("emoji");
      expect(BURST_THEMES.food).toContain(g.kind === "emoji" ? g.text : "");
    }
  });
});

describe("!loot", () => {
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

  it("gives rares and uniques a base line, and nothing else", () => {
    // first rand() picks the rarity, the rest pick the words
    expect(rollLoot(seq(0.85, 0)).base).toBeTruthy(); // rare
    expect(rollLoot(seq(0.98, 0))).toMatchObject({ rarity: "unique", name: "The Streamer's Regret", base: "Leather Belt" });
    expect(rollLoot(seq(0, 0)).base).toBeUndefined();
    expect(rollLoot(seq(0.9999))).toEqual({ rarity: "mirror", name: "Mirror of Kalandra" });
  });

  it("lands every label inside its lane", () => {
    const [lx, ly, lw, lh] = HUD_LANES.loot;
    for (const r of [0, 0.5, 0.9999]) {
      const { x, y } = lootSpot(() => r);
      expect(x).toBeGreaterThanOrEqual(lx);
      expect(y).toBeGreaterThanOrEqual(ly);
      expect(x + LOOT_LABEL.w).toBeLessThanOrEqual(lx + lw);
      expect(y + LOOT_LABEL.h).toBeLessThanOrEqual(ly + lh);
    }
  });

  it("keeps its lane clear of PoE's UI and every other HUD lane", () => {
    const lane = HUD_LANES.loot;
    for (const z of POE_ZONES) expect(overlaps(lane, z.rect), z.label).toBe(false);
    for (const [k, r] of Object.entries(HUD_LANES)) {
      if (k !== "loot") expect(overlaps(lane, r), k).toBe(false);
    }
  });
});
