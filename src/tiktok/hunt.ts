/**
 * The hunt's rules. Evil Boba taunts until chat has beaten the evil out of him;
 * then he is Boba, Rawad's plush, until the moon is full and he turns again.
 * where the monster is, what it is doing, who hit it and what
 * the votes say. No canvas and no sockets in here. The drawing reads this state
 * every frame and empties `cues`, the one-off moments it has to show.
 */
import { TIKTOK_STAGE } from "@/design/stage";
import type { Command, HuntEvent, Settings, Snapshot } from "./events";
import { DEFAULT_SETTINGS } from "./events";
import { ASKS, ASK_SIGNS, GIFTS, THANKS, type Ask } from "./taunts";
import { GIFT_LANDS } from "./events";
import { FEELING_ODD, FOUND, HURT, HURT_CRIT, KIND, KIND_SIGNS, LINES, SIGNS, WOKEN, type Act } from "./taunts";

export const TUNING = {
  /** A typical LIVE hour brings about 39 comments from 7 people (22 LIVEs, Nov-Dec 2026), so a kill takes about ten minutes. */
  hp: 6,
  bossHp: 10,
  /** The same hours bring about 225 likes. With the slow rise on its own, Boba stays sweet for about 13 minutes. */
  likesPerMoon: 100,
  moonRises: 25 * 60,
  /** While he is evil, likes hurt him instead. */
  likesPerHit: 40,
  critChance: 0.2,
  dodgeChance: 0.15,
  /** The same viewer's comments land at most this often, so one person can't machine-gun it. */
  sameViewerGap: 2.5,
  /** Two or three bosses in a five-hour LIVE, so two or three Twitch portals: TikTok dislikes more. */
  bossEvery: 100 * 60,
  /** A boss nobody can kill leaves through the portal anyway. */
  bossStays: 12 * 60,
  calloutGap: 45,
  /**
   * He sits still between bits: he is a side show for a viewer whose eyes wander,
   * not the main attraction (Rawad, 2026-12-28). Still about 75% of the hour, which he confirmed feels right.
   */
  bitEvery: [15, 27],
  /** One rest in this many ends in a few steps to a new spot. */
  strollChance: 0.3,
  /** He asks for a follow or a share this often, and not at all for a while after getting one. */
  askEvery: [7 * 60, 11 * 60],
  askQuietAfter: 3 * 60,
  /** The bits that leave the strip. */
  bigBitGap: 75,
  /** Pixels a second. */
  walk: 110,
  napAfter: 150,
  portalSeconds: 14,
  voteSeconds: { bet: 30, curse: 25 },
  curseSeconds: 30,
  resultSeconds: 7,
  betExpires: 15 * 60,
  maxStars: 12,
  /** Coins in one gift, or one streak of it, for the bigger two reactions. */
  giftMedium: 10,
  giftBig: 30,
  /** What a gift takes off Evil Boba. A big one takes everything. */
  giftDamage: { small: 2, medium: 4 },
  thanksSeconds: 3.2,
} as const;

export type Cue =
  | { k: "join"; name: string; more: number }
  | { k: "hit"; x: number; dmg: number; crit: boolean; gift: boolean }
  | { k: "miss"; x: number }
  | { k: "death"; x: number; boss: boolean }
  | { k: "follow"; name: string }
  | { k: "share"; name: string }
  | { k: "likes"; count: number }
  | { k: "slam" }
  /** The moment he changes. */
  | { k: "poof"; x: number; evil: boolean }
  /** The moment a gift of 10 coins or more reaches him. */
  | { k: "gift"; x: number; big: boolean };

export interface Arrow {
  name: string;
  /** 0 to 1, from the edge to the monster. */
  t: number;
  from: "left" | "right";
  gift: boolean;
  dmg: number;
  crit: boolean;
  dodged: boolean;
  /** A pearl for the good twin, not an arrow. */
  treat: boolean;
}

/** What only the Twitch pet does (src/overlay/pet). */
export type PetAct = "stroll" | "sit" | "treat" | "woken" | "zoom" | "pant" | "crouch" | "air" | "cling" | "dazed" | "wobble" | "dangle" | "trip" | "nerf" | "class";

export interface Monster {
  evil: boolean;
  boss: boolean;
  hp: number;
  max: number;
  x: number;
  dir: 1 | -1;
  act: Act | "walk" | "rest" | PetAct;
  /** The Twitch pet only: how far his feet are off the ground, and whether he is on the way up. */
  lift?: number;
  rise?: number;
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

/** A gift of 10 coins or more, while he reacts to it. */
export interface Gift {
  name: string;
  big: boolean;
  /** Which twin it was sent to. A big one turns the evil one back halfway through. */
  evil: boolean;
  boss: boolean;
  title: string;
  under: string;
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
  hide: 6.8,
  corner: 5,
  sneak: 5.6,
  scheme: 4,
  chew: 4.8,
  wiggle: 3.6,
  perch: 5,
  sign: 4.5,
  laugh: 3,
  dance: 4.5,
  nap: 14,
  callout: 3.6,
  dodge: 1.3,
  ask: 5,
  react: 3,
  gift: 6.5,
  wave: 3.2,
  peekaboo: 4.2,
  hum: 7,
  firefly: 7,
  eat: 2.2,
  turn: 4.2,
  cured: 4.6,
};

/** What it picks from when left alone. */
const BAG: readonly Act[] = ["hide", "hide", "hide", "sneak", "sneak", "scheme", "tongue", "sign", "wiggle", "laugh", "corner", "chew", "perch"];
const KIND_BAG: readonly Act[] = ["firefly", "firefly", "hum", "hum", "peekaboo", "peekaboo", "wave", "sign", "dance", "laugh", "perch"];
const BIG: readonly Act[] = ["corner", "perch", "chew"];

/** Seconds into the bit when its line lands. */
const PUNCHLINE: Partial<Record<Act, number>> = { hide: 4.8, corner: 1.8, sneak: 3.5, chew: 1.4, peekaboo: 2.3, firefly: 4.2 };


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
  /** 0 to 1. Fills while he is good; while he is evil it is his health, and it drains as he is hit. */
  moon = 0;
  portal = 0;
  curse: { kind: "webs" | "slime"; left: number } | null = null;
  stars: string[] = [];
  kills = 0;
  hitsToday = 0;
  lastKill = "";
  settings: Settings = { ...DEFAULT_SETTINGS };
  quiet = false;
  gift: Gift | null = null;
  /** The thank-you on the strip's bottom row for a small gift. */
  thanks: { name: string; t: number } | null = null;

  private sinceBoss = 0;
  private respawn = 0;
  private bossNext = false;
  private bossAge = 0;
  private lastComment = 0;
  private lastCallout = -999;
  private recent: Act[] = [];
  private nextBit = 12;
  private nextAsk = 5 * 60;
  private asks = 0;
  private lastThanks = -999;
  private lastBig = -99;
  private love = 0;
  private warned = false;
  private damageBy = new Map<string, number>();
  private lastShot = new Map<string, number>();
  private voters = new Set<string>();
  private waiting: string[] = [];
  private gifts: { name: string; coins: number }[] = [];
  private toThank: string[] = [];

  constructor(private rnd: () => number = Math.random) {
    this.spawn(true);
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
        this.receive(ev.user, ev.coins);
        break;
      case "like":
        this.cues.push({ k: "likes", count: ev.count });
        if (!this.monster || this.monster.dead) break;
        if (this.monster.evil) this.hurtWithLove(ev.user, ev.count);
        else this.moon = Math.min(1, this.moon + ev.count / TUNING.likesPerMoon);
        break;
      case "follow":
        this.stars = [...this.stars.filter((s) => s !== ev.user), ev.user].slice(-TUNING.maxStars);
        this.cues.push({ k: "follow", name: ev.user });
        this.thank("follow", ev.user);
        break;
      case "share":
        this.cues.push({ k: "share", name: ev.user });
        this.thank("share", ev.user);
        break;
    }
  }

  /** Small gifts fly at him at once. Bigger ones wait their turn, so every one gets its own moment. */
  private receive(name: string, coins: number) {
    if (coins >= TUNING.giftMedium) {
      const same = this.gifts.find((g) => g.name === name);
      if (same) same.coins += coins;
      else this.gifts.push({ name, coins });
      return;
    }
    this.shoot(name, true);
    if (!this.toThank.includes(name) && this.thanks?.name !== name) this.toThank.push(name);
  }

  private tickGifts(dt: number) {
    const m = this.monster;
    if (this.gift && m?.act !== "gift") this.gift = null;
    if (!m || m.dead || this.portal > 0 || this.gift) return;
    if (this.thanks && (this.thanks.t += dt) >= TUNING.thanksSeconds) this.thanks = null;
    if (!this.thanks && this.toThank.length) this.thanks = { name: this.toThank.shift()!, t: 0 };
    if (!this.gifts.length || m.act === "turn" || m.act === "cured" || m.x < LEFT || m.x > RIGHT) return;
    const { name, coins } = this.gifts.shift()!;
    const big = coins >= TUNING.giftBig;
    const words = GIFTS[m.evil ? "evil" : "good"][big ? "big" : "medium"];
    this.start("gift");
    if (big) m.dur = 9;
    m.toX = m.x < W / 2 ? LEFT + 25 : RIGHT - 25;
    this.bubble = null;
    this.gift = { name, big, evil: m.evil, boss: m.boss, title: words.title.split("{n}").join(name), under: this.pick(words.under) };
  }

  /** He steps aside to make room for the thank-you, and then it reaches him. */
  private tickGift(m: Monster, g: Gift, dt: number) {
    const gap = m.toX - m.x;
    m.x += Math.sign(gap) * Math.min(Math.abs(gap), 700 * dt);
    if (this.crossed(m, GIFT_LANDS, dt)) {
      this.cues.push({ k: "gift", x: m.x, big: g.big });
      if (g.evil) {
        this.hitsToday++;
        this.damageBy.set(g.name, (this.damageBy.get(g.name) ?? 0) + TUNING.giftDamage.medium);
        if (g.big) {
          m.evil = false;
          m.boss = false;
          this.moon = 0;
          this.saved(g.name);
          this.cues.push({ k: "poof", x: m.x, evil: false });
        } else m.hp = Math.max(0, m.hp - TUNING.giftDamage.medium);
      }
    }
    if (this.crossed(m, GIFT_LANDS + 1.3, dt)) this.say(this.pick(GIFTS[g.evil ? "evil" : "good"][g.big ? "big" : "medium"].says), g.name, 2.4);
    if (m.t < m.dur) return;
    this.gift = null;
    if (g.big && g.boss) {
      // A boss still ends with the door to Twitch.
      this.monster = null;
      this.openPortal();
    } else if (m.evil && m.hp <= 0) this.die(g.name);
    else this.settle();
  }

  private shoot(name: string, gift: boolean) {
    const m = this.monster;
    if (!m || m.dead || m.act === "turn" || m.act === "cured" || this.arrows.length >= 10) return;
    const last = this.lastShot.get(name);
    if (!gift && last !== undefined && this.time - last < TUNING.sameViewerGap) return;
    this.lastShot.set(name, this.time);
    const from = m.x > W / 2 ? "left" : "right";
    if (!m.evil) {
      this.arrows.push({ name, t: 0, from, gift, dmg: 0, crit: false, dodged: false, treat: true });
      return;
    }
    // A first shot always lands: missing is only funny to someone who has hit it before.
    const dodged = !gift && last !== undefined && (m.act === "walk" || m.act === "rest") && this.rnd() < TUNING.dodgeChance;
    const crit = !dodged && !gift && this.rnd() < TUNING.critChance;
    const dmg = gift ? TUNING.giftDamage.small : crit ? 2 : 1;
    this.arrows.push({ name, t: 0, from, gift, dmg, crit, dodged, treat: false });
  }

  private hurtWithLove(name: string, count: number) {
    this.love += count;
    const m = this.monster!;
    const dmg = Math.min(2, Math.floor(this.love / TUNING.likesPerHit));
    if (dmg < 1 || m.act === "turn") return;
    this.love = 0;
    this.land({ name, t: 1, from: "left", gift: false, dmg, crit: false, dodged: false, treat: false });
  }

  private land(a: Arrow) {
    const m = this.monster;
    // Shot at one twin, landed on the other.
    if (!m || m.dead || a.treat === m.evil || m.act === "turn") return;
    if (a.treat) {
      if (m.act === "rest" || m.act === "walk" || m.act === "nap" || m.act === "wave" || m.act === "hum" || m.act === "sign") this.start("eat", a.name);
      return;
    }
    if (a.dodged) {
      this.cues.push({ k: "miss", x: m.x });
      this.start("dodge", a.name);
      return;
    }
    const was = m.act;
    // A thank-you is on: the hit counts, but it neither interrupts him nor finishes him.
    if (was === "gift") a.dmg = Math.min(a.dmg, m.hp - 1);
    if (a.dmg < 1) return;
    m.hp -= a.dmg;
    m.sinceHit = 0;
    this.hitsToday++;
    this.damageBy.set(a.name, (this.damageBy.get(a.name) ?? 0) + a.dmg);
    this.cues.push({ k: "hit", x: m.x, dmg: a.dmg, crit: a.crit, gift: a.gift });
    if (was === "gift") return;
    if (m.hp <= 0) return this.die(a.name);
    const lines = was === "nap" ? WOKEN : was === "hide" || was === "corner" ? FOUND : a.crit || a.gift ? HURT_CRIT : HURT;
    if (was !== "walk" && was !== "rest") this.settle();
    this.say(this.pick(lines), a.name, 2.2);
  }

  private die(lastHit: string) {
    const m = this.monster!;
    this.bubble = null;
    this.moon = 0;
    const ranked = [...this.damageBy.entries()].sort((x, y) => y[1] - x[1]).map(([n]) => n);
    this.saved(ranked[0] ?? lastHit);
    this.cues.push({ k: "death", x: m.x, boss: m.boss });
    if (m.boss) {
      // He goes through the portal, and Boba walks back in when it closes.
      m.dead = 0.001;
      this.openPortal();
    } else {
      m.evil = false;
      this.scheduleBit();
      this.start("cured");
    }
  }

  private saved(by: string) {
    this.love = 0;
    this.warned = false;
    this.kills++;
    this.lastKill = `${by} saved Boba`;
    this.damageBy.clear();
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
        if (!this.monster || this.monster.dead) this.spawn(false);
        this.turnEvil(true);
        break;
      case "moon":
        if (this.monster && !this.monster.evil) this.moon = 1;
        break;
      case "kill":
        if (this.monster?.evil && !this.monster.dead) this.die("Chat");
        break;
      case "portal":
        this.monster = null;
        this.openPortal();
        break;
      case "taunt":
        if (this.monster && !this.monster.dead) this.start(c.act && c.act in ACT_SECONDS && c.act !== "turn" && c.act !== "cured" && c.act !== "gift" ? (c.act as Act) : this.nextTaunt());
        break;
      case "newlive":
        this.restore({ evil: true, moon: 0, stars: [], kills: 0, hitsToday: 0, lastKill: "", sinceBoss: 0 });
        this.vote = null;
        this.curse = null;
        this.gifts = [];
        this.toThank = [];
        this.thanks = null;
        this.spawn(true);
        break;
      case "ask":
        if (this.monster && !this.monster.dead && this.monster.act !== "turn" && this.monster.act !== "cured") this.ask(c.kind);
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

  spawn(evil: boolean) {
    const right = this.rnd() < 0.5;
    this.monster = { evil, boss: false, hp: TUNING.hp, max: TUNING.hp, x: right ? W + 170 : -170, dir: right ? -1 : 1, act: "walk", t: 0, dur: 0, toX: right ? RIGHT - 80 : LEFT + 80, sign: "", sinceHit: 99, dead: 0 };
    this.damageBy.clear();
    this.arrows = [];
    this.bubble = null;
    this.gift = null;
    this.portal = 0;
    this.respawn = 0;
  }

  /** The full moon. When a boss is due he comes back bigger. */
  private turnEvil(boss: boolean) {
    const m = this.monster!;
    m.evil = true;
    m.boss = boss;
    m.hp = m.max = boss ? TUNING.bossHp : TUNING.hp;
    this.damageBy.clear();
    this.arrows = [];
    this.love = 0;
    this.scheduleBit();
    this.start("turn");
    if (boss) {
      this.bossNext = false;
      this.bossAge = 0;
      this.sinceBoss = 0;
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

  /** Two follows for every share, and every other one is a sign instead of a line. */
  private ask(kind: Ask = this.asks % 3 === 2 ? "share" : "follow") {
    const m = this.monster!;
    const twin = m.evil ? "evil" : "good";
    const [a, b] = TUNING.askEvery;
    this.nextAsk = this.time + a + this.rnd() * (b - a);
    if (this.asks++ % 2 === 1) {
      this.start("sign");
      m.sign = this.pick(ASK_SIGNS[twin][kind]);
      return;
    }
    this.start("ask");
    m.sign = kind;
    this.say(this.pick(ASKS[twin][kind]), "", 4.2);
  }

  private thank(kind: Ask, name: string) {
    this.lastThanks = this.time;
    const m = this.monster;
    if (!m || m.dead || m.x < LEFT || m.x > RIGHT) return;
    if (m.act !== "rest" && m.act !== "walk" && m.act !== "hum" && m.act !== "wave" && m.act !== "scheme" && m.act !== "ask") return;
    this.start("react");
    this.say(this.pick(THANKS[m.evil ? "evil" : "good"][kind]), name, 2.7);
  }

  private scheduleBit() {
    const [a, b] = TUNING.bitEvery;
    this.nextBit = this.time + a + this.rnd() * (b - a);
  }

  private nextTaunt(): Act {
    const big = this.time - this.lastBig > TUNING.bigBitGap;
    const fresh = (this.monster!.evil ? BAG : KIND_BAG).filter((a) => !this.recent.includes(a) && (big || !BIG.includes(a)));
    return this.pick(fresh);
  }

  private start(act: Act, name = "") {
    const m = this.monster!;
    m.act = act;
    m.t = 0;
    m.dur = ACT_SECONDS[act];
    m.toX = LEFT + 60 + this.rnd() * (RIGHT - LEFT - 120);
    if (BIG.includes(act)) this.lastBig = this.time;
    this.recent = [...this.recent, act].slice(-2);
    if (act === "corner") m.dir = m.x > W / 2 ? 1 : -1;
    if (act === "sign" && !m.evil) m.sign = this.pick(KIND_SIGNS);
    else if (act === "sign") m.sign = this.rnd() < 0.5 ? (this.hitsToday === 0 ? "0 HITS TODAY. LOL" : `ONLY ${this.hitsToday} HIT${this.hitsToday === 1 ? "" : "S"} TODAY`) : this.pick(SIGNS);
    if (act === "sneak") m.dir = m.x < W / 2 ? 1 : -1;
    // These speak at their punchline instead (see tick).
    if (act !== "sign" && act !== "cured" && act !== "turn" && act !== "ask" && act !== "react" && act !== "gift" && !(act in PUNCHLINE)) this.say(this.line(act), name, act === "nap" ? 5 : Math.min(2.8, m.dur - 0.3));
  }

  private line(act: Act) {
    return this.pick((!this.monster!.evil && KIND[act]) || LINES[act]);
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
      const step = TUNING.walk * dt;
      if (Math.abs(m.toX - m.x) <= step) return this.settle();
      m.dir = m.toX > m.x ? 1 : -1;
      m.x += m.dir * step;
      return;
    }
    if (m.act === "rest") {
      if (m.t < m.dur) return;
      this.scheduleBit();
      if (this.time >= this.nextAsk) {
        // Someone just did: asking again right away is how it gets annoying.
        if (this.time - this.lastThanks < TUNING.askQuietAfter) this.nextAsk = this.time + 120;
        else return this.ask();
      }
      if (this.time - this.lastComment > TUNING.napAfter && this.rnd() < 0.25 && !this.recent.includes("nap")) this.start("nap");
      else if (this.rnd() < TUNING.strollChance) this.stroll();
      else this.start(this.nextTaunt());
      return;
    }
    if (m.act === "gift" && this.gift) return this.tickGift(m, this.gift, dt);
    if (m.act === "hide") {
      // Down by 0.5 s, two peeks in two places, then out with a jump in a third.
      if (this.crossed(m, 0.7, dt) || this.crossed(m, 2.6, dt) || this.crossed(m, 4.4, dt)) {
        const was = m.x;
        m.x = m.toX;
        m.toX = LEFT + ((was - LEFT + 240 + this.rnd() * 260) % (RIGHT - LEFT));
      }
    }
    if (m.act === "sneak" && m.t < 3) {
      // Three quick creeps with a stop after each.
      if (m.t % 1 > 0.35) m.x = Math.max(LEFT, Math.min(RIGHT, m.x + m.dir * 170 * dt));
    }
    const line = PUNCHLINE[m.act as Act];
    if (line !== undefined && this.crossed(m, line, dt)) this.say(this.line(m.act as Act), "", Math.min(2.4, m.dur - line));
    if (m.act === "corner") {
      const edge = m.dir > 0 ? W + 170 : -170;
      if (m.t < 1.2) m.x += Math.sign(edge - m.x) * Math.min(Math.abs(edge - m.x), 600 * dt);
      else m.x = edge;
    }
    if (m.act === "turn" && this.crossed(m, 1.9, dt)) {
      this.cues.push({ k: "slam" }, { k: "poof", x: m.x, evil: true });
      this.say(this.pick(LINES.turn), "", 2);
    }
    if (m.act === "cured" && this.crossed(m, 1.2, dt)) {
      this.cues.push({ k: "poof", x: m.x, evil: false });
      this.say(this.pick(LINES.cured), "", 2.8);
    }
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
    const free = m && !m.dead && m.x > LEFT && m.x < RIGHT && (m.act === "walk" || m.act === "rest" || m.act === "hum" || m.act === "scheme" || m.act === "sign" || m.act === "dance" || m.act === "laugh");
    if (free && this.time - this.lastCallout > TUNING.calloutGap) {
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

    this.tickMoon(dt);
    if (this.curse && (this.curse.left -= dt) <= 0) this.curse = null;
    if (this.portal > 0) this.portal = Math.max(0, this.portal - dt);
    if (this.bubble && (this.bubble.t += dt) >= this.bubble.dur) this.bubble = null;
    if (this.respawn > 0 && (this.respawn -= dt) <= 0) this.spawn(false);

    this.tickVote(dt);
    this.tickGifts(dt);
    this.tickMonster(dt);

    const m = this.monster;
    if (m?.boss && !m.dead && m.act !== "gift" && (this.bossAge += dt) >= TUNING.bossStays) {
      this.monster = null;
      this.openPortal();
    } else if (m && !m.boss && !m.dead && (m.act === "rest" || m.act === "walk") && this.sinceBoss >= TUNING.bossEvery + 5 * 60) this.turnEvil(true);
  }

  private tickMoon(dt: number) {
    const m = this.monster;
    if (!m || m.dead) return;
    if (m.evil) {
      this.moon = m.hp / m.max;
      return;
    }
    this.moon = Math.min(1, this.moon + dt / TUNING.moonRises);
    const free = m.act === "rest" || (m.act === "walk" && m.x > LEFT && m.x < RIGHT);
    if (free && this.moon >= 1) this.turnEvil(this.bossNext);
    else if (free && this.moon > 0.88 && !this.warned) {
      this.warned = true;
      this.say(this.pick(FEELING_ODD), "", 3);
    }
  }

  /* ── surviving a reload ── */

  snapshot(): Snapshot {
    return { evil: this.monster?.evil ?? false, moon: this.moon, stars: this.stars, kills: this.kills, hitsToday: this.hitsToday, lastKill: this.lastKill, sinceBoss: this.sinceBoss };
  }

  restore(s: Snapshot) {
    this.moon = Math.min(0.99, Math.max(0, s.moon));
    this.stars = s.stars.slice(-TUNING.maxStars);
    this.kills = s.kills;
    this.hitsToday = s.hitsToday;
    this.lastKill = s.lastKill;
    this.sinceBoss = s.sinceBoss;
    if (this.monster) this.monster.evil = s.evil ?? true;
  }
}
