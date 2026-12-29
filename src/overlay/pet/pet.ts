/**
 * Boba on Twitch: a pet who lives on the stream. No health, no votes, no asks;
 * he only reacts. These are the rules, kept apart from the drawing (which he
 * shares with the TikTok hunt) so they can be tested with a fake clock.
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
  /** Seconds he stays put between strolls: still most of the time, so he never competes with the game. */
  rest: [50, 120] as const,
  /** Seconds between the small things he does on his own. */
  idle: [150, 300] as const,
  /** Stage pixels a second. */
  pace: 42,
  /** He answers to his name at most this often, so nobody can make him dance. */
  nameGap: 20_000,
  /** The last stretch of a countdown, in ms, when he can't sit still. */
  excited: 60_000,
} as const;

type Act = Monster["act"];
const SECONDS: Partial<Record<Act, number>> = { wave: 3.2, peekaboo: 4.2, react: 3, treat: 3.2, gift: 9, hide: 6.8, dance: 4.5, woken: 4.4, hum: 7, firefly: 7 };
const IDLE: readonly Act[] = ["hum", "firefly", "peekaboo"];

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

/** Shared through storage, so he is still asleep in the lounge if he was asleep in the game. */
export interface PetMemory {
  lastChat: number;
}

export class Pet {
  readonly monster: Monster;
  readonly gift: Gift = { name: "", big: true, evil: false, boss: false, title: "", under: "" };
  private msgs: number[] = [];
  private lastChat: number;
  private lastName = -Infinity;
  private prio = 0;
  private next: Act[] = [];
  private restLeft: number;
  private idleLeft: number;
  private until = 0;

  constructor(
    private spot: PetSpot,
    now: number,
    memory: PetMemory | null = null,
    private random: () => number = Math.random,
  ) {
    // a clock that ran backwards must not leave him awake for ever
    this.lastChat = memory && memory.lastChat <= now ? memory.lastChat : now;
    const x = this.place();
    this.monster = { evil: false, boss: false, hp: 1, max: 1, x, dir: 1, act: "rest", t: 0, dur: 0, toX: x, sign: "", sinceHit: 99, dead: 0 };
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

  /** Somebody spoke. `named` is whether they said his name. */
  chat(now: number, named: boolean) {
    const wasAsleep = this.asleep;
    this.lastChat = now;
    this.msgs.push(now);
    if (named && now - this.lastName >= PET.nameGap) {
      this.lastName = now;
      if (wasAsleep) this.react(["woken"], NAME);
      else this.react([this.random() < 0.7 ? "wave" : "peekaboo"], NAME);
    } else if (wasAsleep || this.monster.act === "sit") this.settle(now);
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

  /** The source was hidden and is back: whatever he was in the middle of is stale. */
  shown(now: number) {
    this.next = [];
    this.prio = 0;
    this.settle(now);
  }

  tick(dt: number, now: number) {
    const m = this.monster;
    m.t += dt;
    while (this.msgs.length && now - this.msgs[0]! > 60_000) this.msgs.shift();

    if (m.act === "stroll" || m.act === "walk") return this.step(dt, now);
    if (m.dur && m.t < m.dur) return;
    if (m.dur) {
      const next = this.next.shift();
      if (next) return this.start(next);
      this.prio = 0;
      // he was on his way somewhere: finish the trip rather than settle in front of the camera
      if (Math.abs(m.toX - m.x) > 4) return this.walk();
      this.settle(now);
    }

    const left = this.until - now;
    if (left > 0 && left < PET.excited) {
      if (m.act !== "rest") this.settle(now);
      this.idleLeft = Math.min(this.idleLeft, 6) - dt;
      if (this.idleLeft <= 0) {
        this.idleLeft = 6;
        this.start("dance");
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
      this.start(IDLE[Math.floor(this.random() * IDLE.length)]!);
    } else if (this.restLeft <= 0) {
      this.restLeft = this.between(PET.rest);
      // too quiet to go anywhere, or a spot with no room to
      if (want === "rest") this.wander();
    }
  }

  /** Off to another spot, if there is one worth the walk. */
  wander() {
    const m = this.monster;
    for (let i = 0; i < 8; i++) {
      const x = this.place();
      if (Math.abs(x - m.x) < 150) continue;
      m.toX = x;
      return this.walk();
    }
  }

  private walk() {
    this.pose(this.msgs.length >= PET.busy ? "walk" : "stroll");
    this.monster.dir = this.monster.toX > this.monster.x ? 1 : -1;
  }

  private step(dt: number, now: number) {
    const m = this.monster;
    const left = m.toX - m.x;
    const go = PET.pace * (m.act === "walk" ? 1.5 : 1) * dt;
    if (Math.abs(left) > go) m.x += Math.sign(left) * go;
    else {
      m.x = m.toX;
      this.settle(now);
    }
  }

  private react(acts: readonly Act[], prio: number) {
    if (prio < this.prio) return;
    this.prio = prio;
    this.next = acts.slice(1);
    this.start(acts[0]!);
  }

  private start(act: Act) {
    this.pose(act);
    this.monster.dur = SECONDS[act] ?? 3;
  }

  private pose(act: Act) {
    Object.assign(this.monster, { act, t: 0, dur: 0 });
  }

  private settle(now: number) {
    const quiet = now - this.lastChat;
    this.monster.toX = this.monster.x;
    this.pose(quiet >= PET.sleepAfter ? "nap" : quiet >= PET.sitAfter ? "sit" : "rest");
  }

  /** Somewhere he may stop: inside his run, and clear of the camera. */
  private place() {
    const { from, to, avoid } = this.spot;
    const parts: [number, number][] = avoid ? [[from, avoid[0]], [avoid[1], to]] : [[from, to]];
    const open = parts.filter(([a, b]) => b >= a);
    const [a, b] = open[Math.floor(this.random() * open.length)] ?? [from, to];
    return a + this.random() * (b - a);
  }

  private between([a, b]: readonly [number, number]) {
    return a + this.random() * (b - a);
  }
}
