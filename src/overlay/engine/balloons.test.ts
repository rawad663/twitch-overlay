import { describe, expect, it } from "vitest";
import { CONFIG } from "@/config/config";
import { STAGE_W } from "@/design/stage";
import { BalloonField } from "./balloons";
import type { BalloonGlyph } from "../chat/emotes";

const fire: BalloonGlyph = { kind: "emoji", text: "🔥" };

describe("BalloonField", () => {
  it("spawns one particle per glyph", () => {
    const f = new BalloonField();
    f.spawn([fire]);
    expect(f.balloons).toHaveLength(1);
    expect(f.balloons[0]!.glyph).toEqual(fire);
  });

  it("spawns near the bottom, rising, with a life in CONFIG range", () => {
    const f = new BalloonField();
    f.spawn([fire]);
    const b = f.balloons[0]!;
    expect(b.y).toBeGreaterThan(800);
    expect(b.vy).toBeLessThan(0);
    expect(b.max).toBeGreaterThanOrEqual(CONFIG.balloonMinLife);
    expect(b.max).toBeLessThanOrEqual(CONFIG.balloonMaxLife);
  });

  it("caps a dump at balloonPerMessage", () => {
    const f = new BalloonField();
    f.spawn(Array.from({ length: 20 }, () => fire));
    expect(f.balloons).toHaveLength(CONFIG.balloonPerMessage);
  });

  it("drops the oldest once the field hits balloonMax", () => {
    const f = new BalloonField();
    for (let i = 0; i < CONFIG.balloonMax + 10; i++) f.spawn([fire]);
    expect(f.balloons).toHaveLength(CONFIG.balloonMax);
  });

  it("ignores an empty spawn", () => {
    const f = new BalloonField();
    f.spawn([]);
    expect(f.balloons).toHaveLength(0);
  });
});

describe("BalloonField.burst", () => {
  const glyphs = (n: number) => Array.from({ length: n }, () => fire);

  it("floats a whole burst, past the per-message cap, staggered across the width", () => {
    const f = new BalloonField();
    f.burst(glyphs(50));
    expect(f.balloons).toHaveLength(50);
    const slot = (STAGE_W - 180) / 50;
    f.balloons.forEach((b, i) => {
      expect(Math.floor((b.x - 90) / slot)).toBe(i);
      expect(b.delay).toBeLessThan(CONFIG.balloonsSpreadFrames);
    });
    expect(new Set(f.balloons.map((b) => b.delay)).size).toBeGreaterThan(1);
  });

  it("fits a full burst on screen, and no more than balloonMax after several", () => {
    const f = new BalloonField();
    f.burst(glyphs(1000));
    expect(f.balloons).toHaveLength(CONFIG.balloonsMaxCount);
    for (let i = 0; i < 5; i++) f.burst(glyphs(CONFIG.balloonsMaxCount));
    expect(f.balloons).toHaveLength(CONFIG.balloonMax);
  });
});

describe("BalloonField.rain", () => {
  it("drops that many orbs from above the stage, falling", () => {
    const f = new BalloonField();
    f.rain(15);
    expect(f.drops).toHaveLength(15);
    for (const d of f.drops) {
      expect(d.y).toBeLessThan(0);
      expect(d.vy).toBeGreaterThan(0);
      expect(d.delay).toBeLessThan(CONFIG.rainSpreadFrames);
    }
  });

  it("spreads one storm across the whole width", () => {
    const f = new BalloonField();
    f.rain(15);
    const xs = f.drops.map((d) => d.x).sort((a, b) => a - b);
    expect(xs[0]).toBeLessThan(STAGE_W / 10);
    expect(xs.at(-1)).toBeGreaterThan(STAGE_W * 0.9);
    // one per slot: no two orbs of one storm share a slot
    const slot = (STAGE_W - 120) / 15;
    for (let i = 1; i < xs.length; i++) expect(xs[i]! - xs[i - 1]!).toBeGreaterThan(slot * 0.29);
  });

  it("caps one call at rainMaxCount and the screen at rainOnScreen", () => {
    const f = new BalloonField();
    f.rain(1000);
    expect(f.drops).toHaveLength(CONFIG.rainMaxCount);
    for (let i = 0; i < 10; i++) f.rain(CONFIG.rainMaxCount);
    expect(f.drops).toHaveLength(CONFIG.rainOnScreen);
  });

  it("ignores zero", () => {
    const f = new BalloonField();
    f.rain(0);
    expect(f.drops).toHaveLength(0);
  });
});
