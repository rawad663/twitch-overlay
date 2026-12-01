import { describe, expect, it } from "vitest";
import { CONFIG } from "@/config/config";
import { TIERS } from "../director/tiers";
import { CHATTER_CUE, compose, cueFor, cueGain, length, type CueSource, type SoundCue } from "./cues";

const cue = (src: CueSource): SoundCue => cueFor(src)!;

/** Smallest to biggest, the way a viewer should be able to hear it. */
const LADDER: [string, CueSource][] = [
  ["a few bits", { type: "cheer", amount: 5 }],
  ["a cheer", { type: "cheer", amount: 300 }],
  ["a big cheer", { type: "bigcheer", amount: CONFIG.bigCheer }],
  ["a huge cheer", { type: "bigcheer", amount: CONFIG.bigCheer * 10 }],
  ["a sub", { type: "sub", plan: 1 }],
  ["a tier 2 sub", { type: "sub", plan: 2 }],
  ["a tier 3 sub", { type: "sub", plan: 3 }],
  ["a small raid", { type: "raid", amount: 3 }],
  ["a raid", { type: "raid", amount: 30 }],
  ["a big raid", { type: "raid", amount: 500 }],
];

describe("cueFor", () => {
  it("stays silent for the things that happen all the time", () => {
    expect(cueFor({ type: "welcome" })).toBeNull();
    expect(cueFor({ type: "system" })).toBeNull();
  });

  it("gives a follow its own chime, shorter and quieter than any sub", () => {
    const follow = cue({ type: "follow" });
    const sub = cue({ type: "sub", plan: 1 });
    expect(follow.kind).toBe("follow");
    expect(cueGain(follow)).toBeLessThan(cueGain(sub));
    expect(length(compose(follow))).toBeLessThan(length(compose(sub)));
  });

  it("makes every rung louder than the one below it", () => {
    const gains = LADDER.map(([, src]) => cueGain(cue(src)));
    for (let i = 1; i < gains.length; i++) {
      expect(gains[i], LADDER[i]![0]).toBeGreaterThan(gains[i - 1]!);
    }
  });

  it("makes every rung longer than the one below it", () => {
    const secs = LADDER.map(([, src]) => length(compose(cue(src))));
    for (let i = 1; i < secs.length; i++) {
      expect(secs[i], LADDER[i]![0]).toBeGreaterThan(secs[i - 1]!);
    }
  });

  it("puts a gift at least level with a sub of the same tier", () => {
    for (const plan of [1, 2, 3] as const) {
      const sub = cue({ type: "sub", plan });
      const gift = cue({ type: "gift", plan });
      expect(cueGain(gift)).toBeGreaterThanOrEqual(cueGain(sub));
      expect(length(compose(gift))).toBeGreaterThan(length(compose(sub)));
    }
  });

  it("puts any gift bomb above any single sub, and grows with the count", () => {
    const top = cue({ type: "gift", plan: 3 });
    const bombs = [5, 20, 100].map((amount) => cue({ type: "massgift", amount }));
    expect(cueGain(bombs[0]!)).toBeGreaterThan(cueGain(top));
    expect(length(compose(bombs[0]!))).toBeGreaterThan(length(compose(top)));
    for (let i = 1; i < bombs.length; i++) {
      expect(cueGain(bombs[i]!)).toBeGreaterThan(cueGain(bombs[i - 1]!));
      expect(length(compose(bombs[i]!))).toBeGreaterThan(length(compose(bombs[i - 1]!)));
    }
  });

  it("lifts a gift bomb for a higher tier", () => {
    const t1 = cue({ type: "massgift", amount: 10, plan: 1 });
    const t3 = cue({ type: "massgift", amount: 10, plan: 3 });
    expect(t3.power).toBeGreaterThan(t1.power);
  });

  it("stops growing rather than running away on absurd numbers", () => {
    expect(cue({ type: "raid", amount: 50_000 }).power).toBe(1);
    expect(cue({ type: "massgift", amount: 5000, plan: 3 }).size).toBe(1);
    expect(cue({ type: "bigcheer", amount: 10_000_000 }).size).toBe(1);
  });

  it("treats a missing amount as the smallest of its kind", () => {
    expect(cue({ type: "raid" }).size).toBe(0);
    expect(cue({ type: "cheer" }).size).toBe(0);
    expect(cue({ type: "sub" }).size).toBe(0);
  });
});

describe("the chatter ding", () => {
  const follow = compose(cue({ type: "follow" }));
  const ding = compose(CHATTER_CUE);

  it("stays off the alert ladder: no alert type reaches it", () => {
    for (const type of Object.keys(TIERS) as CueSource["type"][]) {
      expect(cueFor({ type })?.kind, type).not.toBe("chatter");
    }
  });

  it("is quieter than any sub and no longer than the follow chime", () => {
    expect(cueGain(CHATTER_CUE)).toBeLessThan(cueGain(cue({ type: "sub", plan: 1 })));
    expect(length(ding)).toBeLessThanOrEqual(length(follow));
  });

  it("can't be mistaken for the follow chime: fewer notes, and falling", () => {
    expect(ding.length).toBeLessThan(follow.length);
    expect(ding.at(-1)!.f).toBeLessThan(ding[0]!.f);
    expect(follow.at(-1)!.f).toBeGreaterThan(follow[0]!.f);
  });

  it("only writes notes Web Audio can schedule", () => {
    for (const n of ding) {
      expect(n.f).toBeGreaterThan(0);
      expect(n.g).toBeGreaterThan(0);
      expect(n.dur).toBeGreaterThan(0);
      expect(n.at).toBeGreaterThanOrEqual(0);
    }
  });
});

describe("compose", () => {
  const everything: CueSource[] = [
    ...LADDER.map(([, src]) => src),
    { type: "follow" },
    { type: "gift", plan: 1 },
    { type: "gift", plan: 3 },
    { type: "massgift", amount: 1 },
    { type: "massgift", amount: 100, plan: 3 },
  ];

  it("finishes while its own banner is still on screen", () => {
    // the next banner can start `alertGap` after this one leaves; a sound that
    // outlived its banner would play over the next alert's
    for (const src of everything) {
      expect(length(compose(cue(src))) * 1000, src.type).toBeLessThan(TIERS[src.type].dur);
    }
  });

  it("only writes notes Web Audio can schedule", () => {
    // exponential ramps throw on zero or negative targets
    for (const src of everything) {
      for (const n of compose(cue(src))) {
        expect(n.f).toBeGreaterThan(0);
        expect(n.g).toBeGreaterThan(0);
        expect(n.dur).toBeGreaterThan(0);
        expect(n.at).toBeGreaterThanOrEqual(0);
      }
    }
  });
});
