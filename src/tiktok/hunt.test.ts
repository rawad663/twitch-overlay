import { describe, expect, it } from "vitest";
import { cleanName, followerCount, giftEvent, makeLikeCounter, voteOf } from "./feed";
import { Hunt, TUNING } from "./hunt";

const run = (h: Hunt, seconds: number, dt = 1 / 30) => {
  for (let s = 0; s < seconds; s += dt) h.tick(dt);
};
/** Mid-range rolls: no crits, no dodges. */
const steady = () => new Hunt(() => 0.6);

describe("the hunt", () => {
  it("dies after its health in comments, credits the top hunter and comes back", () => {
    const h = steady();
    for (let i = 0; i < TUNING.hp; i++) {
      h.event({ type: "comment", user: i < 4 ? "Sam" : "Alex" });
      run(h, TUNING.sameViewerGap + 0.5);
    }
    expect(h.lastKill).toBe("Sam killed Gloomhorn");
    expect(h.cues.some((c) => c.k === "loot" && c.labels.length === 2)).toBe(true);
    run(h, 7);
    expect(h.monster?.dead).toBe(0);
    expect(h.monster?.hp).toBe(TUNING.hp);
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
    h.monster!.act = "walk";
    h.event({ type: "comment", user: "Sam" });
    expect(h.arrows[0]!.dodged).toBe(true);
  });

  it("fills the moon with likes, then doubles damage until it wanes", () => {
    const h = steady();
    h.event({ type: "like", user: "Sam", count: TUNING.likesPerMoon });
    expect(h.full).toBeGreaterThan(0);
    h.event({ type: "comment", user: "Sam" });
    expect(h.arrows[0]!.dmg).toBe(2);
    run(h, TUNING.fullMoonSeconds + 1);
    expect(h.moon).toBe(0);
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
    for (const act of ["tongue", "hide", "corner", "lick", "wiggle", "perch", "sign", "laugh", "dance", "nap"]) expect(seen).toContain(act);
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
    expect(h.snapshot()).toEqual({ moon: 0, stars: [], kills: 0, hitsToday: 0, lastKill: "", sinceBoss: 0 });
    expect(h.monster?.hp).toBe(TUNING.hp);
  });

  it("carries the moon, stars and boss clock over a reload", () => {
    const h = steady();
    h.event({ type: "follow", user: "Sam" });
    h.event({ type: "like", user: "Sam", count: 40 });
    run(h, 10);
    const again = steady();
    again.restore(JSON.parse(JSON.stringify(h.snapshot())));
    expect(again.stars).toEqual(["Sam"]);
    expect(again.moon).toBeCloseTo(0.4);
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
