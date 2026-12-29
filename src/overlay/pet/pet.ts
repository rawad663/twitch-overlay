/**
 * Boba on Twitch: a pet who lives on the stream. No health, no votes, no asks.
 * He reacts to chat and alerts, and between them he amuses himself like a small
 * kid would: zoomies, climbing on the chat box, a toy blaster. These are the
 * rules, kept apart from the drawing (which he shares with the TikTok hunt) so
 * they can be tested with a fake clock.
 *
 * Chat reaches him as "someone spoke" and "they said his name", never as text.
 */
import type { PetSpot } from "@/design/stage";
import type { AlertType } from "../director/tiers";
import type { Gift, Monster } from "@/tiktok/hunt";

export const PET = {
  /** Chat has been silent this long: he sits, then he falls asleep. */
  sitAfter: 3 * 60_000,
  sleepAfter: 6 * 60_000,
  /** This many messages in a minute is a busy chat, and he walks with a bounce. */
  busy: 10,
  /** Seconds he stays put between walks. */
  rest: [35, 80] as const,
  /** Seconds between the things he gets up to on his own. */
  idle: [45, 100] as const,
  /** Seconds he sits on something he climbed. */
  perch: [30, 60] as const,
  /** Pixels a second at full size; a smaller Boba covers less ground. */
  stroll: 90,
  walk: 140,
  zoom: 1100,
  /** He answers to his name at most this often, so nobody can make him dance. */
  nameGap: 20_000,
  /** The last stretch of a countdown, in ms, when he can't sit still. */
  excited: 60_000,
} as const;

type Act = Monster["act"];
type Pace = "stroll" | "walk" | "zoom";
type Step =
  | { k: "walk"; x: number; pace: Pace }
  /** `slip` is how fast he slides down while he does it. */
  | { k: "act"; act: Act; dur: number; slip?: number; reaction?: boolean }
  /** `hang` is a jump that ends holding on to something, with nothing under his feet. */
  | { k: "hop"; x: number; y: number; apex?: number; dur: number; hang?: boolean };
type Bit = "class" | "zoomies" | "nerf" | "trip" | "climb" | "card" | "firefly" | "hum" | "peekaboo";

const SECONDS: Partial<Record<Act, number>> = { wave: 3.2, peekaboo: 4.2, react: 3, treat: 3.2, gift: 9, hide: 6.8, dance: 4.5, woken: 4.4, hum: 7, firefly: 7, nerf: 6.6, trip: 3.6, class: 7.4 };

/** The Path of Exile 2 classes he can turn into for a moment, after Rawad's Boba class art. */
export const CLASSES = ["warrior", "ranger", "sorceress", "monk", "witch"] as const;

/** What each banner does to him, and who wins when two land together. */
const REACTION: Partial<Record<AlertType, { acts: readonly Act[]; prio: number }>> = {
  welcome: { acts: ["wave"], prio: 1 },
  follow: { acts: ["react"], prio: 2 },
  cheer: { acts: ["treat"], prio: 3 },
  sub: { acts: ["treat"], prio: 4 },
  gift: { acts: ["treat"], prio: 4 },
  bigcheer: { acts: ["gift"], prio: 5 },
  massgift: { acts: ["gift"], prio: 5 },
  // the crowd arrives: he ducks out of sight, peeks, then joins in
  raid: { acts: ["hide", "dance"], prio: 6 },
};
const NAME = 2;
/** Half his width at full size. */
const HALF = 105;

/** Shared through storage, so he is still asleep in the lounge if he was asleep in the game. */
export interface PetMemory {
  lastChat: number;
}

export class Pet {
  readonly monster: Monster;
  readonly gift: Gift = { name: "", big: true, evil: false, boss: false, title: "", under: "" };
  /** Where his feet are on the stage, and the surface under him. */
  y: number;
  base: number;
  private plan: Step[] = [];
  private cur: (Step & { t: number; x0: number; y0: number; b0: number }) | null = null;
  private msgs: number[] = [];
  private lastChat: number;
  private lastName = -Infinity;
  private prio = 0;
  private restLeft: number;
  private idleLeft: number;
  private until = 0;
  private last: Bit | "" = "";
  /** A support card standing on his floor: somewhere to climb, and not somewhere to stand in front of. */
  private shelf: { x0: number; x1: number; y: number } | null = null;

  constructor(
    private spot: PetSpot,
    now: number,
    memory: PetMemory | null = null,
    private random: () => number = Math.random,
  ) {
    // a clock that ran backwards must not leave him awake for ever
    this.lastChat = memory && memory.lastChat <= now ? memory.lastChat : now;
    this.y = this.base = spot.floor;
    const x = this.place();
    this.monster = { evil: false, boss: false, hp: 1, max: 1, x, dir: 1, act: "rest", t: 0, dur: 0, toX: x, sign: "", sinceHit: 99, dead: 0, lift: 0, rise: 0 };
    this.restLeft = this.between(PET.rest);
    this.idleLeft = this.between(PET.idle);
    this.settle(now);
  }

  get memory(): PetMemory {
    return { lastChat: this.lastChat };
  }
  get asleep() {
    return this.monster.act === "nap";
  }
  /** Nothing planned: he is resting, sitting or asleep. */
  get idle() {
    return !this.cur && !this.plan.length;
  }
  get doing(): Bit | "" {
    return this.idle ? "" : this.last;
  }

  /** Somebody spoke. `named` is whether they said his name. */
  chat(now: number, named: boolean) {
    const wasAsleep = this.asleep;
    this.lastChat = now;
    this.msgs.push(now);
    if (named && now - this.lastName >= PET.nameGap) {
      this.lastName = now;
      if (wasAsleep) this.react(["woken"], NAME);
      else this.react([this.random() < 0.7 ? "wave" : "peekaboo"], NAME);
    } else if (this.idle && (wasAsleep || this.monster.act === "sit")) this.settle(now);
  }

  /** A banner went up. He reacts with it, not when Twitch sent it. */
  alert(type: AlertType) {
    const r = REACTION[type];
    if (r) this.react(r.acts, r.prio);
  }

  /** When the starting-soon or BRB timer ends, or 0. */
  countdown(until: number) {
    this.until = until;
  }

  /** The support card's top-left corner while it is up, or null. */
  card(at: { x: number; y: number } | null) {
    const { floor, scale } = this.spot;
    const stands = at && at.y + 176 >= floor - 20 && at.y < floor - 60 * scale;
    const shelf = stands ? { x0: at.x, x1: at.x + 320, y: at.y } : null;
    const was = this.shelf;
    if (was && shelf && was.x0 === shelf.x0 && was.y === shelf.y) return;
    this.shelf = shelf;
    // It went out from under him.
    if (was && this.y < floor && !(this.cur?.k === "hop" && this.cur.y === floor)) {
      this.plan = [];
      this.begin({ k: "hop", x: this.monster.x, y: floor, apex: 0, dur: 0.38 });
      this.plan = [{ k: "act", act: "dazed", dur: 1.6 }, { k: "walk", x: this.place(), pace: "stroll" }];
    }
  }

  /** The source was hidden and is back: whatever he was in the middle of is stale. */
  shown(now: number) {
    this.plan = [];
    this.cur = null;
    this.prio = 0;
    if (this.y !== this.spot.floor) this.monster.x = this.place();
    this.y = this.base = this.spot.floor;
    this.monster.lift = 0;
    this.settle(now);
  }

  tick(dt: number, now: number) {
    const m = this.monster;
    m.t += dt;
    while (this.msgs.length && now - this.msgs[0]! > 60_000) this.msgs.shift();

    if (this.cur) {
      if (!this.run(dt)) return;
      this.cur = null;
    }
    const next = this.plan.shift();
    if (next) return this.begin(next);
    if (m.dur) {
      this.prio = 0;
      this.settle(now);
    }

    const left = this.until - now;
    if (left > 0 && left < PET.excited) {
      if (m.act !== "rest") this.settle(now);
      this.idleLeft = Math.min(this.idleLeft, 5) - dt;
      if (this.idleLeft <= 0) {
        this.idleLeft = 5;
        if (this.last === "zoomies") this.go("" as Bit, [{ k: "act", act: "dance", dur: 4.5 }]);
        else this.zoomies();
      }
      return;
    }

    const quiet = now - this.lastChat;
    const want: Act = quiet >= PET.sleepAfter ? "nap" : quiet >= PET.sitAfter ? "sit" : "rest";
    if (want !== m.act) this.pose(want);
    if (want === "nap") return;

    this.restLeft -= dt;
    this.idleLeft -= dt;
    if (this.idleLeft <= 0) {
      this.idleLeft = this.between(PET.idle);
      this.play();
    } else if (this.restLeft <= 0) {
      this.restLeft = this.between(PET.rest);
      // too quiet to go anywhere, or a spot with no room to
      if (want === "rest") this.wander();
    }
  }

  /** Off to another spot, if there is one worth the walk. */
  wander() {
    for (let i = 0; i < 8; i++) {
      const x = this.place();
      if (Math.abs(x - this.monster.x) < 150) continue;
      return this.go("" as Bit, [{ k: "walk", x, pace: this.msgs.length >= PET.busy ? "walk" : "stroll" }]);
    }
  }

  /** Something to do, never the same thing twice running. */
  play(which?: Bit, as?: (typeof CLASSES)[number]) {
    const bag: Bit[] = ["class", "class", "class", "zoomies", "zoomies", "nerf", "nerf", "trip", "firefly", "hum", "peekaboo"];
    if (this.spot.climb) bag.push("climb", "climb", "climb");
    if (this.shelf) bag.push("card", "card", "card");
    let bit = which;
    for (let i = 0; !bit && i < 12; i++) {
      const b = bag[Math.floor(this.random() * bag.length)]!;
      if (b !== this.last) bit = b;
    }
    switch (bit) {
      case "zoomies":
        return this.zoomies();
      case "climb":
        return this.climb();
      case "card":
        return this.cardHop();
      case "trip":
        return this.trip();
      case "class":
        this.monster.sign = as ?? CLASSES[Math.floor(this.random() * CLASSES.length)]!;
      // falls through: he faces the open side for both
      case "nerf": {
        const [a, b] = this.range();
        this.monster.dir = this.monster.x < (a + b) / 2 ? 1 : -1;
        return this.go(bit, [this.act(bit)]);
      }
      default:
        if (bit) this.go(bit, [this.act(bit)]);
    }
  }

  /* ── the things he gets up to ── */

  private zoomies() {
    const [a, b] = this.range();
    const m = this.monster;
    const far = m.x < (a + b) / 2 ? b : a;
    const near = far === a ? b : a;
    m.dir = far > m.x ? 1 : -1;
    const laps: Step[] = [{ k: "walk", x: far, pace: "zoom" }, { k: "walk", x: near, pace: "zoom" }];
    if (this.random() < 0.5) laps.push({ k: "walk", x: far, pace: "zoom" });
    this.go("zoomies", [{ k: "act", act: "crouch", dur: 0.5 }, ...laps, { k: "walk", x: this.place(), pace: "zoom" }, { k: "act", act: "pant", dur: 2.6 }]);
  }

  private trip() {
    const [a, b] = this.range();
    const m = this.monster;
    const to = m.x < (a + b) / 2 ? Math.min(b, m.x + 420 * this.spot.scale + 60) : Math.max(a, m.x - 420 * this.spot.scale - 60);
    if (Math.abs(to - m.x) < 90) return this.zoomies();
    this.go("trip", [{ k: "walk", x: (m.x + to) / 2, pace: "stroll" }, this.act("trip"), { k: "walk", x: this.place(), pace: "stroll" }]);
  }

  /** Up onto the chat box, by way of the command cards. It can take him a couple of goes. */
  private climb() {
    const c = this.spot.climb;
    if (!c) return;
    const { floor, scale } = this.spot;
    const steps: Step[] = [{ k: "walk", x: c.launch, pace: "walk" }];
    if (this.random() < 0.5) {
      // Short. He catches the edge, kicks, and slides off.
      steps.push(
        { k: "act", act: "crouch", dur: 0.5 },
        { k: "hop", x: c.edge - 34 * scale, y: c.step.y + 96 * scale, apex: 30, dur: 0.42, hang: true },
        { k: "act", act: "cling", dur: 1.2, slip: 26 * scale },
        { k: "hop", x: c.launch, y: floor, apex: 0, dur: 0.34 },
        { k: "act", act: "dazed", dur: 1.5 },
      );
    }
    steps.push({ k: "act", act: "crouch", dur: 0.6 }, { k: "hop", x: c.step.x, y: c.step.y, dur: 0.55 }, { k: "act", act: "wobble", dur: 0.7 });
    if (this.random() < 0.5) {
      // Nowhere near high enough. He has a think about it.
      steps.push({ k: "act", act: "crouch", dur: 0.5 }, { k: "hop", x: c.step.x, y: c.step.y, apex: (c.step.y - c.top.y) * 0.45, dur: 0.8 }, { k: "act", act: "sit", dur: 1.2 });
    }
    steps.push(
      { k: "act", act: "crouch", dur: 1.4 },
      { k: "hop", x: c.top.x, y: c.top.y, dur: 0.95 },
      { k: "act", act: "wobble", dur: 1.1 },
      { k: "act", act: "react", dur: 3 },
      { k: "act", act: "dangle", dur: this.between(PET.perch) },
      { k: "act", act: "crouch", dur: 0.5 },
      { k: "hop", x: c.launch, y: floor, dur: 0.85 },
      { k: "act", act: "pant", dur: 1.6 },
      { k: "walk", x: this.place(), pace: "stroll" },
    );
    this.go("climb", steps);
  }

  /** Up onto the support card for a sit. */
  private cardHop() {
    const s = this.shelf;
    if (!s) return;
    const { floor, scale, from, to } = this.spot;
    const gap = (HALF + 30) * scale;
    const sides = [s.x0 - gap, s.x1 + gap].filter((x) => x >= from && x <= to);
    if (!sides.length) return this.zoomies();
    const side = sides.reduce((p, q) => (Math.abs(q - this.monster.x) < Math.abs(p - this.monster.x) ? q : p));
    const mid = (s.x0 + s.x1) / 2;
    this.go("card", [
      { k: "walk", x: side, pace: "walk" },
      { k: "act", act: "crouch", dur: 0.7 },
      { k: "hop", x: mid + (side < mid ? -60 : 60), y: s.y, dur: 0.6 },
      { k: "act", act: "wobble", dur: 0.8 },
      { k: "act", act: "dangle", dur: this.between(PET.perch) },
      { k: "act", act: "crouch", dur: 0.4 },
      { k: "hop", x: side, y: floor, dur: 0.55 },
      { k: "walk", x: this.place(), pace: "stroll" },
    ]);
  }

  /* ── the engine ── */

  private go(bit: Bit, steps: Step[]) {
    this.last = bit;
    // Whatever it is, he gets down first.
    const floor = this.spot.floor;
    if (this.y < floor && !(this.cur?.k === "hop" && this.cur.y === floor)) steps = [{ k: "act", act: "crouch", dur: 0.4 }, { k: "hop", x: this.spot.climb?.launch ?? this.monster.x, y: floor, dur: 0.8 }, ...steps];
    this.plan = steps;
    this.begin(this.plan.shift()!);
  }

  private act(act: Act): Step {
    return { k: "act", act, dur: SECONDS[act] ?? 3 };
  }

  private begin(step: Step) {
    const m = this.monster;
    this.cur = { ...step, t: 0, x0: m.x, y0: this.y, b0: this.base };
    if (!(step.k === "act" && step.reaction)) this.prio = 0;
    if (step.k !== "act" && step.x !== m.x) m.dir = step.x > m.x ? 1 : -1;
    if (step.k === "walk") {
      this.pose(step.pace === "zoom" ? "zoom" : step.pace);
      m.toX = step.x;
    } else if (step.k === "hop") {
      this.pose("air");
      m.dur = step.dur;
    } else {
      this.pose(step.act);
      m.dur = step.dur;
    }
  }

  /** Moves the step along; true once it is over. */
  private run(dt: number) {
    const c = this.cur!;
    const m = this.monster;
    c.t += dt;
    if (c.k === "walk") {
      const left = c.x - m.x;
      const go = PET[c.pace] * this.spot.scale * dt;
      if (Math.abs(left) > go) m.x += Math.sign(left) * go;
      else m.x = c.x;
      return m.x === c.x;
    }
    if (c.k === "act") {
      if (c.slip) this.y += c.slip * dt;
      m.lift = Math.max(0, this.base - this.y);
      return c.t >= c.dur;
    }
    const p = Math.min(1, c.t / c.dur);
    const dy = c.y - c.y0;
    // Up: over the top and down onto it. Down: a little hop first.
    const apex = c.apex ?? (dy < 0 ? -dy / 2.2 + 30 : dy / 2.4 + 20);
    m.x = c.x0 + (c.x - c.x0) * p;
    this.y = c.y0 + dy * p - 4 * apex * p * (1 - p);
    m.rise = dy - 4 * apex * (1 - 2 * p) < 0 ? 1 : -1;
    // The surface under him: where he left from, until he is over where he is going.
    const to = c.hang ? c.b0 : c.y;
    this.base = dy < 0 ? (p > 0.5 && this.y <= to ? to : c.b0) : p < 0.25 ? c.b0 : to;
    if (p >= 1) {
      this.y = c.y;
      this.base = to;
      m.rise = 0;
    }
    m.lift = Math.max(0, this.base - this.y);
    return p >= 1;
  }

  private react(acts: readonly Act[], prio: number) {
    if (prio < this.prio) return;
    const steps: Step[] = acts.map((act) => ({ ...this.act(act), reaction: true }));
    const c = this.cur;
    this.plan = this.plan.filter((s) => !(s.k === "act" && s.reaction));
    // Off the ground, it waits until he has landed.
    if (c && (c.k === "hop" || this.y !== this.base)) {
      const i = c.k === "hop" ? 0 : this.plan.findIndex((s) => s.k === "hop") + 1;
      this.plan.splice(i, 0, ...steps);
      return;
    }
    // He goes back to what he was doing afterwards.
    if (c?.k === "walk") this.plan.unshift({ k: "walk", x: c.x, pace: c.pace });
    else if (c?.k === "act" && c.act === "dangle") this.plan.unshift({ k: "act", act: "dangle", dur: Math.max(4, c.dur - c.t) });
    this.plan.unshift(...steps);
    this.begin(this.plan.shift()!);
    this.prio = prio;
  }

  private pose(act: Act) {
    Object.assign(this.monster, { act, t: 0, dur: 0 });
  }

  private settle(now: number) {
    const quiet = now - this.lastChat;
    this.monster.toX = this.monster.x;
    this.pose(quiet >= PET.sleepAfter ? "nap" : quiet >= PET.sitAfter ? "sit" : "rest");
  }

  /** How far he may run. */
  private range(): readonly [number, number] {
    return this.spot.run ?? [this.spot.from, this.spot.to];
  }

  /** Somewhere he may stop: inside his walk, clear of the camera and not in front of the support card. */
  private place() {
    const { from, to, avoid, scale } = this.spot;
    let open: [number, number][] = [[from, to]];
    const cut = (a: number, b: number) => (open = open.flatMap(([p, q]): [number, number][] => (b <= p || a >= q ? [[p, q]] : [[p, a], [b, q]])).filter(([p, q]) => q >= p));
    if (avoid) cut(avoid[0], avoid[1]);
    if (this.shelf) cut(this.shelf.x0 - HALF * scale, this.shelf.x1 + HALF * scale);
    const [a, b] = open[Math.floor(this.random() * open.length)] ?? [from, to];
    return a + this.random() * (b - a);
  }

  private between([a, b]: readonly [number, number]) {
    return a + this.random() * (b - a);
  }
}
