/**
 * The hunt's rules: where the monster is, what it is doing, who hit it and what
 * the votes say. No canvas and no sockets in here. The drawing reads this state
 * every frame and empties `cues`, the one-off moments it has to show.
 */
import { TIKTOK_STAGE } from "@/design/stage";
import type { Command, HuntEvent, Settings, Snapshot } from "./events";
import { DEFAULT_SETTINGS } from "./events";
import { FOUND, HURT, HURT_CRIT, LINES, LOOT, MOONSTRUCK, SIGNS, WOKEN, type Act } from "./taunts";

export const TUNING = {
  /** A typical LIVE hour brings about 39 comments from 7 people (22 LIVEs, Nov-Dec 2026), so a kill takes about ten minutes. */
  hp: 6,
  bossHp: 10,
  /** The same hours bring about 225 likes: a full moon roughly twice an hour. */
  likesPerMoon: 100,
  fullMoonSeconds: 20,
  critChance: 0.2,
  dodgeChance: 0.15,
  /** The same viewer's comments land at most this often, so one person can't machine-gun it. */
  sameViewerGap: 2.5,
  /** Two or three bosses in a five-hour LIVE, so two or three Twitch portals: TikTok dislikes more. */
  bossEvery: 100 * 60,
  /** A boss nobody can kill leaves through the portal anyway. */
  bossStays: 12 * 60,
  calloutGap: 45,
  /** He sits still between bits. Constant movement pulled eyes off Rawad and the game (2026-12-28). */
  bitEvery: [24, 38],
  /** The bits that cross the strip or leave it. */
  bigBitGap: 100,
  /** Pixels a second. */
  walk: 110,
  moonWalk: 190,
  napAfter: 150,
  portalSeconds: 14,
  voteSeconds: { bet: 30, curse: 25 },
  curseSeconds: 30,
  resultSeconds: 7,
  betExpires: 15 * 60,
  maxStars: 12,
} as const;

export type Cue =
  | { k: "join"; name: string; more: number }
  | { k: "hit"; x: number; dmg: number; crit: boolean; gift: boolean }
  | { k: "miss"; x: number }
  | { k: "death"; x: number; boss: boolean }
  | { k: "loot"; x: number; labels: string[] }
  | { k: "follow"; name: string }
  | { k: "share"; name: string }
  | { k: "likes"; count: number }
  | { k: "slam" };

export interface Arrow {
  name: string;
  /** 0 to 1, from the edge to the monster. */
  t: number;
  from: "left" | "right";
  gift: boolean;
  dmg: number;
  crit: boolean;
  dodged: boolean;
}

export interface Monster {
  boss: boolean;
  hp: number;
  max: number;
  x: number;
  dir: 1 | -1;
  act: Act | "walk" | "rest";
  /** Seconds into the act, and how long it lasts. */
  t: number;
  dur: number;
  /** Where he is walking to, or where a hiding monster comes up again. */
  toX: number;
  sign: string;
  sinceHit: number;
  /** Seconds since it died, 0 while alive. */
  dead: number;
}

export interface Bubble {
  text: string;
  t: number;
  dur: number;
}

export interface Vote {
  kind: "bet" | "curse";
  t: number;
  a: number;
  b: number;
  phase: "open" | "locked" | "result";
  /** Seconds into the phase. */
  p: number;
  result: string;
}

const ACT_SECONDS: Record<Act, number> = {
  tongue: 3.4,
  hide: 6,
  corner: 5,
  lick: 5,
  wiggle: 3.6,
  perch: 5,
  sign: 4.5,
  laugh: 3,
  dance: 4.5,
  nap: 14,
  callout: 3.6,
  dodge: 1.3,
};

/** What it picks from when left alone. */
const BAG: readonly Act[] = ["tongue", "tongue", "sign", "sign", "laugh", "wiggle", "hide", "dance", "corner", "perch", "lick"];
const BIG: readonly Act[] = ["hide", "dance", "corner", "perch", "lick"];

const W = TIKTOK_STAGE.w;
const LEFT = 150;
const RIGHT = W - 150;

export class Hunt {
  time = 0;
  monster: Monster | null = null;
  arrows: Arrow[] = [];
  bubble: Bubble | null = null;
  cues: Cue[] = [];
  vote: Vote | null = null;
  moon = 0;
  /** Seconds of full moon left. */
  full = 0;
  portal = 0;
  curse: { kind: "webs" | "slime"; left: number } | null = null;
  followers: number | null = null;
  stars: string[] = [];
  kills = 0;
  hitsToday = 0;
  lastKill = "";
  settings: Settings = { ...DEFAULT_SETTINGS };
  quiet = false;

  private sinceBoss = 0;
  private respawn = 0;
  private bossNext = false;
  private bossAge = 0;
  private lastComment = 0;
  private lastCallout = -99;
  private recent: Act[] = [];
  private nextBit = 12;
  private lastBig = -99;
  private damageBy = new Map<string, number>();
  private lastShot = new Map<string, number>();
  private voters = new Set<string>();
  private waiting: string[] = [];

  constructor(private rnd: () => number = Math.random) {
    this.spawn(false);
    this.monster!.x = 330;
  }

  /* ── what viewers do ── */

  event(ev: HuntEvent) {
    switch (ev.type) {
      case "join":
        this.waiting.push(ev.user);
        break;
      case "comment":
        this.lastComment = this.time;
        if (ev.vote && this.vote?.phase === "open") this.castVote(ev.user, ev.vote);
        else this.shoot(ev.user, false);
        break;
      case "gift":
        this.lastComment = this.time;
        this.shoot(ev.user, true);
        break;
      case "like":
        this.cues.push({ k: "likes", count: ev.count });
        if (this.full <= 0) {
          this.moon = Math.min(1, this.moon + ev.count / TUNING.likesPerMoon);
          if (this.moon >= 1) this.fullMoon();
        }
        break;
      case "follow":
        if (this.followers !== null) this.followers++;
        this.stars = [...this.stars.filter((s) => s !== ev.user), ev.user].slice(-TUNING.maxStars);
        this.cues.push({ k: "follow", name: ev.user });
        break;
      case "share":
        this.cues.push({ k: "share", name: ev.user });
        break;
      case "followers":
        this.followers = ev.count;
        break;
    }
  }

  private shoot(name: string, gift: boolean) {
    const m = this.monster;
    if (!m || m.dead || this.arrows.length >= 10) return;
    const last = this.lastShot.get(name);
    if (!gift && last !== undefined && this.time - last < TUNING.sameViewerGap) return;
    this.lastShot.set(name, this.time);
    // A first shot always lands: missing is only funny to someone who has hit it before.
    const dodged = !gift && last !== undefined && (m.act === "walk" || m.act === "rest") && this.rnd() < TUNING.dodgeChance;
    const crit = !dodged && !gift && this.rnd() < TUNING.critChance;
    const dmg = (gift ? 3 : crit ? 2 : 1) * (this.full > 0 ? 2 : 1);
    this.arrows.push({ name, t: 0, from: m.x > W / 2 ? "left" : "right", gift, dmg, crit, dodged });
  }

  private land(a: Arrow) {
    const m = this.monster;
    if (!m || m.dead) return;
    if (a.dodged) {
      this.cues.push({ k: "miss", x: m.x });
      this.start("dodge", a.name);
      return;
    }
    const was = m.act;
    m.hp -= a.dmg;
    m.sinceHit = 0;
    this.hitsToday++;
    this.damageBy.set(a.name, (this.damageBy.get(a.name) ?? 0) + a.dmg);
    this.cues.push({ k: "hit", x: m.x, dmg: a.dmg, crit: a.crit, gift: a.gift });
    if (m.hp <= 0) return this.die(a.name);
    const lines = was === "nap" ? WOKEN : was === "hide" || was === "corner" ? FOUND : a.crit || a.gift ? HURT_CRIT : HURT;
    if (was !== "walk" && was !== "rest") this.settle();
    this.say(this.pick(lines), a.name, 2.2);
  }

  private die(lastHit: string) {
    const m = this.monster!;
    m.dead = 0.001;
    this.bubble = null;
    this.kills++;
    const ranked = [...this.damageBy.entries()].sort((x, y) => y[1] - x[1]).map(([n]) => n);
    const top = ranked[0] ?? lastHit;
    this.lastKill = `${top} killed ${m.boss ? "the Boss" : "Gloomhorn"}`;
    this.damageBy.clear();
    this.cues.push({ k: "death", x: m.x, boss: m.boss });
    if (m.boss) this.openPortal();
    else {
      const first = Math.floor(this.rnd() * LOOT.length);
      const labels = ranked.slice(0, 3).map((n, i) => `${n}'s ${LOOT[(first + i * 2) % LOOT.length]}`);
      this.cues.push({ k: "loot", x: m.x, labels });
      this.respawn = 6;
    }
  }

  private fullMoon() {
    this.moon = 1;
    this.full = TUNING.fullMoonSeconds;
    this.cues.push({ k: "slam" });
    if (this.monster && !this.monster.dead) this.walk();
    this.say(this.pick(MOONSTRUCK), "", 2.6);
  }

  /* ── what Rawad does from the control page ── */

  command(c: Command) {
    switch (c.cmd) {
      case "bet":
      case "curse":
        this.vote = { kind: c.cmd, t: 0, a: 0, b: 0, phase: "open", p: 0, result: "" };
        this.voters.clear();
        break;
      case "result":
        if (this.vote?.kind === "bet" && this.vote.phase !== "result") this.settleBet(c.lived);
        break;
      case "boss":
        this.spawn(true);
        break;
      case "kill":
        if (this.monster && !this.monster.dead) this.die("Chat");
        break;
      case "portal":
        this.monster = null;
        this.openPortal();
        break;
      case "taunt":
        if (this.monster && !this.monster.dead) this.start(c.act && c.act in ACT_SECONDS ? (c.act as Act) : this.nextTaunt());
        break;
      case "newlive":
        this.restore({ moon: 0, stars: [], kills: 0, hitsToday: 0, lastKill: "", sinceBoss: 0 });
        this.full = 0;
        this.vote = null;
        this.curse = null;
        this.spawn(false);
        break;
      case "quiet":
        this.quiet = c.on;
        if (c.on) this.bubble = null;
        break;
    }
  }

  private castVote(name: string, v: 1 | 2) {
    if (this.voters.has(name) || !this.vote) return;
    this.voters.add(name);
    if (v === 1) this.vote.a++;
    else this.vote.b++;
  }

  private settleBet(lived: boolean) {
    const v = this.vote!;
    const wrong = lived ? v.b : v.a;
    const head = lived ? "He lived." : "He died.";
    v.result =
      v.a + v.b === 0
        ? `${head} Nobody dared to bet.`
        : wrong === 0
          ? `${head} Chat called it.`
          : lived
            ? `${head} ${wrong} of you owe${wrong === 1 ? "s" : ""} him an apology.`
            : `${head} ${wrong} of you believed in him. Awkward.`;
    v.phase = "result";
    v.p = 0;
  }

  private tickVote(dt: number) {
    const v = this.vote;
    if (!v) return;
    v.t += dt;
    v.p += dt;
    if (v.phase === "open" && v.p >= TUNING.voteSeconds[v.kind]) {
      v.p = 0;
      if (v.kind === "bet") v.phase = "locked";
      else {
        v.phase = "result";
        const webs = v.a >= v.b;
        v.result = webs ? "Chat chose cobwebs." : "Chat chose slime.";
        this.curse = { kind: webs ? "webs" : "slime", left: TUNING.curseSeconds };
      }
    }
    const over = v.phase === "result" ? v.p > (v.kind === "bet" ? TUNING.resultSeconds : 3) : v.phase === "locked" && v.p > TUNING.betExpires;
    if (over) this.vote = null;
  }

  /* ── the monster ── */

  spawn(boss: boolean) {
    const right = this.rnd() < 0.5;
    const hp = boss ? TUNING.bossHp : TUNING.hp;
    this.monster = { boss, hp, max: hp, x: right ? W + 170 : -170, dir: right ? -1 : 1, act: "walk", t: 0, dur: 0, toX: right ? RIGHT - 80 : LEFT + 80, sign: "", sinceHit: 99, dead: 0 };
    this.damageBy.clear();
    this.arrows = [];
    this.bubble = null;
    this.portal = 0;
    this.respawn = 0;
    if (boss) {
      this.bossNext = false;
      this.bossAge = 0;
      this.sinceBoss = 0;
      this.cues.push({ k: "slam" });
    }
  }

  private openPortal() {
    this.portal = TUNING.portalSeconds;
    this.respawn = TUNING.portalSeconds + 1;
  }

  private walk() {
    const m = this.monster!;
    m.act = "walk";
    m.t = 0;
    m.dur = 0;
  }

  /** After anything he does: sit down where he is, or walk back on first. */
  private settle() {
    const m = this.monster!;
    if (this.full > 0) return this.walk();
    if (m.x < LEFT || m.x > RIGHT) {
      m.toX = m.x < LEFT ? LEFT + 80 : RIGHT - 80;
      return this.walk();
    }
    m.act = "rest";
    m.t = 0;
    m.dur = Math.max(8, this.nextBit - this.time);
  }

  /** A few steps to a new spot, towards the side with more room. */
  private stroll() {
    const m = this.monster!;
    m.toX = Math.max(LEFT, Math.min(RIGHT, m.x + (m.x < W / 2 ? 1 : -1) * (220 + this.rnd() * 220)));
    this.walk();
  }

  private scheduleBit() {
    const [a, b] = TUNING.bitEvery;
    this.nextBit = this.time + a + this.rnd() * (b - a);
  }

  private nextTaunt(): Act {
    const big = this.time - this.lastBig > TUNING.bigBitGap;
    const fresh = BAG.filter((a) => !this.recent.includes(a) && (big || !BIG.includes(a)));
    return this.pick(fresh);
  }

  private start(act: Act, name = "") {
    const m = this.monster!;
    m.act = act;
    m.t = 0;
    m.dur = ACT_SECONDS[act];
    m.toX = LEFT + 60 + this.rnd() * (RIGHT - LEFT - 120);
    if (BIG.includes(act)) this.lastBig = this.time;
    this.recent = [...this.recent, act].slice(-3);
    if (act === "corner") m.dir = m.x > W / 2 ? 1 : -1;
    if (act === "sign") m.sign = this.rnd() < 0.5 ? (this.hitsToday === 0 ? "0 HITS TODAY. LOL" : `ONLY ${this.hitsToday} HIT${this.hitsToday === 1 ? "" : "S"} TODAY`) : this.pick(SIGNS);
    // Hiding, the corner and the close-up speak when the face shows up (see tick).
    if (act !== "hide" && act !== "corner" && act !== "lick" && act !== "sign") this.say(this.pick(LINES[act]), name, act === "nap" ? 5 : Math.min(2.8, m.dur - 0.3));
  }

  private say(line: string, name: string, dur: number) {
    if (this.quiet) return;
    this.bubble = { text: line.split("{n}").join(name || "you"), t: 0, dur };
  }

  private pick<T>(list: readonly T[]): T {
    return list[Math.floor(this.rnd() * list.length) % list.length]!;
  }

  private crossed(m: Monster, at: number, dt: number) {
    return m.t >= at && m.t - dt < at;
  }

  private tickMonster(dt: number) {
    const m = this.monster;
    if (!m) return;
    m.t += dt;
    m.sinceHit += dt;
    if (m.dead) {
      m.dead += dt;
      return;
    }
    if (m.act === "walk") {
      if (this.full > 0) {
        // Moonstruck, he paces from side to side.
        m.x += m.dir * TUNING.moonWalk * dt;
        if (m.x > RIGHT) m.dir = -1;
        if (m.x < LEFT) m.dir = 1;
        m.toX = m.x;
        return;
      }
      const step = TUNING.walk * dt;
      if (Math.abs(m.toX - m.x) <= step) return this.settle();
      m.dir = m.toX > m.x ? 1 : -1;
      m.x += m.dir * step;
      return;
    }
    if (m.act === "rest") {
      if (m.t < m.dur) return;
      this.scheduleBit();
      if (this.time - this.lastComment > TUNING.napAfter && this.rnd() < 0.25 && !this.recent.includes("nap")) this.start("nap");
      else if (this.rnd() < 0.3) this.stroll();
      else this.start(this.nextTaunt());
      return;
    }
    if (m.act === "hide") {
      // Down by 0.5 s, peeking from 1.6 s somewhere else, out with a jump at 4 s.
      if (this.crossed(m, 0.7, dt)) m.x = m.toX;
      if (this.crossed(m, 4, dt)) this.say(this.pick(LINES.hide), "", 1.8);
    }
    if (m.act === "corner") {
      const edge = m.dir > 0 ? W + 170 : -170;
      if (m.t < 1.2) m.x += Math.sign(edge - m.x) * Math.min(Math.abs(edge - m.x), 600 * dt);
      else m.x = edge;
      if (this.crossed(m, 1.8, dt)) this.say(this.pick(LINES.corner), "", 2.2);
    }
    if (m.act === "lick" && this.crossed(m, 0.8, dt)) this.say(this.pick(LINES.lick), "", 2.4);
    if (m.t >= m.dur) {
      this.settle();
    }
  }

  private tickJoins() {
    const first = this.waiting[0];
    if (first === undefined) return;
    // Names that arrive together share one line, so a rush reads as a crowd and not a queue.
    this.cues.push({ k: "join", name: first, more: this.waiting.length - 1 });
    this.waiting = [];
    const m = this.monster;
    const free = m && !m.dead && m.x > LEFT && m.x < RIGHT && (m.act === "walk" || m.act === "rest" || m.act === "sign" || m.act === "dance" || m.act === "laugh");
    if (free && this.full <= 0 && this.time - this.lastCallout > TUNING.calloutGap) {
      this.lastCallout = this.time;
      this.start("callout", first);
    }
  }

  private joinClock = 0;

  tick(dt: number) {
    this.time += dt;
    this.sinceBoss += dt;
    if (this.sinceBoss >= TUNING.bossEvery) this.bossNext = true;

    if ((this.joinClock += dt) >= 1.5) {
      this.joinClock = 0;
      this.tickJoins();
    }

    this.arrows = this.arrows.filter((a) => {
      a.t += dt * 1.5;
      if (a.t < 1) return true;
      this.land(a);
      return false;
    });

    if (this.full > 0 && (this.full -= dt) <= 0) {
      this.full = 0;
      this.moon = 0;
    }
    if (this.curse && (this.curse.left -= dt) <= 0) this.curse = null;
    if (this.portal > 0) this.portal = Math.max(0, this.portal - dt);
    if (this.bubble && (this.bubble.t += dt) >= this.bubble.dur) this.bubble = null;
    if (this.respawn > 0 && (this.respawn -= dt) <= 0) this.spawn(this.bossNext);

    this.tickVote(dt);
    this.tickMonster(dt);

    const m = this.monster;
    if (m?.boss && !m.dead && (this.bossAge += dt) >= TUNING.bossStays) {
      this.monster = null;
      this.openPortal();
    } else if (m && !m.boss && !m.dead && this.sinceBoss >= TUNING.bossEvery + 5 * 60) this.spawn(true);
  }

  /* ── surviving a reload ── */

  snapshot(): Snapshot {
    return { moon: this.moon, stars: this.stars, kills: this.kills, hitsToday: this.hitsToday, lastKill: this.lastKill, sinceBoss: this.sinceBoss };
  }

  restore(s: Snapshot) {
    this.moon = Math.min(0.99, Math.max(0, s.moon));
    this.stars = s.stars.slice(-TUNING.maxStars);
    this.kills = s.kills;
    this.hitsToday = s.hitsToday;
    this.lastKill = s.lastKill;
    this.sinceBoss = s.sinceBoss;
  }
}
