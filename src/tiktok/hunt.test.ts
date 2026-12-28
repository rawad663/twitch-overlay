import { describe, expect, it } from "vitest";
import { cleanName, followerCount, giftEvent, makeLikeCounter, voteOf } from "./feed";
import { Hunt, TUNING } from "./hunt";

const run = (h: Hunt, seconds: number, dt = 1 / 30) => {
  for (let s = 0; s < seconds; s += dt) h.tick(dt);
};
/** Mid-range rolls: no crits, no dodges. */
const steady = () => new Hunt(() => 0.6);
/** Boba himself, sitting still. */
const good = () => {
  const h = steady();
  h.restore({ evil: false, moon: 0, stars: [], kills: 0, hitsToday: 0, lastKill: "", sinceBoss: 0 });
  run(h, 5);
  return h;
};

describe("the hunt", () => {
  it("turns back into Boba when chat has beaten the evil out, and credits the top hunter", () => {
    const h = steady();
    for (let i = 0; i < TUNING.hp; i++) {
      expect(h.monster!.evil).toBe(true);
      h.event({ type: "comment", user: i < 4 ? "Sam" : "Alex" });
      run(h, TUNING.sameViewerGap + 0.5);
    }
    expect(h.lastKill).toBe("Sam saved Boba");
    expect(h.cues.some((c) => c.k === "loot" && c.labels.length === 2)).toBe(true);
    expect(h.monster).toMatchObject({ evil: false, dead: 0 });
    expect(h.moon).toBeLessThan(0.05);
  });

  it("feeds Boba instead of hurting him, and nothing chat sends can turn him by force", () => {
    const h = good();
    h.event({ type: "comment", user: "Sam" });
    expect(h.arrows[0]!.treat).toBe(true);
    run(h, 1);
    expect(h.monster).toMatchObject({ evil: false, act: "eat", hp: TUNING.hp });
    expect(h.bubble?.text).toContain("Sam");
  });

  it("limits one viewer's fire rate", () => {
    const h = steady();
    for (let i = 0; i < 5; i++) h.event({ type: "comment", user: "Sam" });
    expect(h.arrows).toHaveLength(1);
  });

  it("never dodges a viewer's first shot, and can dodge the next", () => {
    const h = new Hunt(() => 0);
    h.event({ type: "comment", user: "Sam" });
    expect(h.arrows[0]!.dodged).toBe(false);
    run(h, 3);
    h.monster!.act = "rest";
    h.event({ type: "comment", user: "Sam" });
    expect(h.arrows[0]!.dodged).toBe(true);
  });

  it("turns evil when likes fill the moon", () => {
    const h = good();
    h.event({ type: "like", user: "Sam", count: TUNING.likesPerMoon });
    run(h, 6);
    expect(h.monster).toMatchObject({ evil: true, boss: false, hp: TUNING.hp });
    expect(h.moon).toBe(1);
  });

  it("turns evil on its own in a LIVE with no likes, after about 25 minutes", () => {
    const h = good();
    run(h, TUNING.moonRises - 60, 0.1);
    expect(h.monster!.evil).toBe(false);
    run(h, 120, 0.1);
    expect(h.monster!.evil).toBe(true);
  });

  it("lets likes hurt the evil twin, and drains the moon with his health", () => {
    const h = steady();
    h.event({ type: "like", user: "Sam", count: TUNING.likesPerHit });
    run(h, 0.1);
    expect(h.monster!.hp).toBe(TUNING.hp - 1);
    expect(h.moon).toBeCloseTo(1 - 1 / TUNING.hp);
  });

  it("groups arrivals and taunts one by name", () => {
    const h = steady();
    ["Sam", "Alex", "Noor"].forEach((user) => h.event({ type: "join", user }));
    run(h, 1.7);
    expect(h.cues).toContainEqual({ k: "join", name: "Sam", more: 2 });
    expect(h.monster?.act).toBe("callout");
    expect(h.bubble?.text).toContain("Sam");
  });

  it("counts one vote each, and settles the bet both ways", () => {
    const h = steady();
    h.command({ cmd: "bet" });
    h.event({ type: "comment", user: "Sam", vote: 2 });
    h.event({ type: "comment", user: "Sam", vote: 2 });
    h.event({ type: "comment", user: "Alex", vote: 1 });
    expect([h.vote!.a, h.vote!.b]).toEqual([1, 1]);
    expect(h.arrows).toHaveLength(0);
    run(h, TUNING.voteSeconds.bet + 1);
    expect(h.vote!.phase).toBe("locked");
    h.command({ cmd: "result", lived: true });
    expect(h.vote!.result).toBe("He lived. 1 of you owes him an apology.");
    run(h, TUNING.resultSeconds + 1);
    expect(h.vote).toBeNull();
  });

  it("opens the Twitch portal two or three times in five quiet hours, never more", () => {
    let i = 0;
    const h = new Hunt(() => (i = (i * 16807 + 11) % 2147483647) / 2147483647);
    let portals = 0;
    let was = 0;
    for (let s = 0; s < 5 * 3600; s += 0.1) {
      h.tick(0.1);
      if (h.portal > was) portals++;
      was = h.portal;
      h.cues = [];
    }
    expect(portals).toBeGreaterThanOrEqual(2);
    expect(portals).toBeLessThanOrEqual(3);
  });

  it("gives the twins different bits: neither is seen doing the other's", () => {
    let i = 1;
    const h = new Hunt(() => (i = (i * 16807) % 2147483647) / 2147483647);
    const seen = { evil: new Set<string>(), good: new Set<string>() };
    for (let s = 0; s < 5 * 3600; s += 0.1) {
      if (Math.round(s * 10) % 900 === 0) h.event({ type: "comment", user: `V${Math.round(s)}` });
      h.tick(0.1);
      h.cues = [];
      if (h.monster) seen[h.monster.evil ? "evil" : "good"].add(h.monster.act);
    }
    for (const act of ["hide", "sneak", "scheme", "chew", "tongue", "wiggle", "corner"]) {
      expect(seen.evil).toContain(act);
      expect(seen.good).not.toContain(act);
    }
    for (const act of ["firefly", "hum", "peekaboo", "wave", "eat", "dance"]) {
      expect(seen.good).toContain(act);
      expect(seen.evil).not.toContain(act);
    }
  });

  it("asks for a follow or a share only now and then, and backs off after getting one", () => {
    let i = 3;
    const h = new Hunt(() => (i = (i * 16807) % 2147483647) / 2147483647);
    let asks = 0;
    let was = "";
    const count = (seconds: number) => {
      for (let s = 0; s < seconds; s += 0.1) {
        h.tick(0.1);
        h.cues = [];
        const m = h.monster;
        const asking = !!m && (m.act === "ask" || (m.act === "sign" && /FOLLOW|STAR|FRIEND|TELL|SHAR/.test(m.sign)));
        if (asking && was !== m!.act) asks++;
        was = m?.act ?? "";
      }
    };
    count(2 * 3600);
    expect(asks).toBeGreaterThanOrEqual(9);
    expect(asks).toBeLessThanOrEqual(16);
    asks = 0;
    for (let k = 0; k < 20; k++) {
      h.event({ type: "follow", user: `F${k}` });
      count(150);
    }
    expect(asks).toBe(0);
  });

  it("runs every taunt on its own and always settles down after it", () => {
    let i = 1;
    const h = new Hunt(() => (i = (i * 16807) % 2147483647) / 2147483647);
    const seen = new Set<string>();
    for (let s = 0; s < 7200; s += 0.05) {
      h.tick(0.05);
      if (h.monster) {
        seen.add(h.monster.act);
        expect(h.monster.t).toBeLessThan(45);
      }
    }
    for (const act of ["tongue", "hide", "corner", "sneak", "scheme", "chew", "wiggle", "perch", "sign", "laugh", "nap"]) expect(seen).toContain(act);
  });

  it("sits still most of a normal LIVE hour, and still does a bit about every half minute", () => {
    let i = 7;
    const h = new Hunt(() => (i = (i * 16807) % 2147483647) / 2147483647);
    let still = 0;
    let bits = 0;
    let was = "";
    for (let s = 0; s < 3600; s += 0.1) {
      // The median hour: 146 arrivals and 39 comments.
      if (Math.round(s * 10) % 247 === 0) h.event({ type: "join", user: `V${Math.round(s)}` });
      if (Math.round(s * 10) % 923 === 0) h.event({ type: "comment", user: "Sam" });
      h.tick(0.1);
      h.cues = [];
      const act = h.monster?.act ?? "";
      if (act === "rest" || act === "nap" || !h.monster || h.monster.dead) still++;
      if (act !== was && act !== "rest" && act !== "walk") bits++;
      was = act;
    }
    expect(still / 36000).toBeGreaterThan(0.7);
    expect(bits).toBeGreaterThan(90);
  });

  it("starts clean when a different LIVE begins", () => {
    const h = steady();
    h.event({ type: "follow", user: "Sam" });
    h.event({ type: "comment", user: "Sam" });
    run(h, 2);
    h.command({ cmd: "newlive" });
    expect(h.snapshot()).toEqual({ evil: true, moon: 0, stars: [], kills: 0, hitsToday: 0, lastKill: "", sinceBoss: 0 });
    expect(h.monster?.hp).toBe(TUNING.hp);
  });

  it("carries the twin, moon, stars and boss clock over a reload", () => {
    const h = good();
    h.event({ type: "follow", user: "Sam" });
    h.event({ type: "like", user: "Sam", count: 40 });
    run(h, 10);
    const again = steady();
    again.restore(JSON.parse(JSON.stringify(h.snapshot())));
    expect(again.stars).toEqual(["Sam"]);
    expect(again.moon).toBeCloseTo(h.moon);
    expect(again.monster!.evil).toBe(false);
  });
});

describe("the feed", () => {
  const ok = () => false;
  it("cleans names for the screen", () => {
    expect(cleanName("  Sam\u202e\u200b ", ok)).toBe("Sam");
    expect(cleanName("", ok)).toBe("A viewer");
    expect(cleanName("buy at cheap.com", ok)).toBe("A viewer");
    expect(cleanName("anything", () => true)).toBe("A viewer");
    expect(cleanName("abcdefghijklmnopqrstuvwxyz", ok)).toBe("abcdefghijklmno…");
    expect(Array.from(cleanName("😀".repeat(30), ok))).toHaveLength(16);
  });
  it("reads only votes from comment text", () => {
    expect(voteOf({ content: " 1 " })).toBe(1);
    expect(voteOf({ content: "!2" })).toBe(2);
    expect(voteOf({ comment: "2" })).toBe(2);
    expect(voteOf({ content: "12" })).toBeUndefined();
  });
  it("counts a gift streak once", () => {
    expect(giftEvent({ gift: { type: 1 }, repeatCount: 3 }, "Sam")).toBeNull();
    expect(giftEvent({ gift: { type: 1 }, repeatCount: 5, repeatEnd: true }, "Sam")).toEqual({ type: "gift", user: "Sam", count: 5 });
  });
  it("uses the jump in the like total", () => {
    const c = makeLikeCounter();
    expect(c({ count: 5, total: "1000" })).toBe(5);
    expect(c({ count: 5, total: "1050" })).toBe(50);
    expect(c({ count: 5, total: "900" })).toBe(5);
  });
  it("finds the follower count or says it does not know", () => {
    expect(followerCount({ data: { owner: { follow_info: { follower_count: 1500 } } } })).toBe(1500);
    expect(followerCount({ data: {} })).toBeNull();
  });
});
