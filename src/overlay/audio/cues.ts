import { CONFIG } from "@/config/config";
import type { AlertType } from "../director/tiers";

/**
 * What an alert sounds like, decided without touching Web Audio so the ladder
 * can be tested: `cueFor` places an alert on it, `compose` writes the notes,
 * and `sound.ts` only renders them.
 *
 * The ladder is the point. A viewer should be able to tell how big a gain was
 * with their eyes closed, so every rung is longer AND louder than the one
 * below it:
 *
 *   cheer < big cheer < sub < tier 2 < tier 3 < mass gift / raid < big raid
 *
 * The follow chime is a cue too, but it is not a rung: a follow isn't a gain,
 * so it keeps one fixed level of its own, below any sub.
 *
 * The chatter ding is off the ladder altogether, because it is never on
 * stream: it is the streamer's private nudge that someone new has spoken,
 * played only by the `?mode=ding` source that OBS monitors but does not output.
 */
export type CueKind = "chatter" | "follow" | "cheer" | "bigcheer" | "sub" | "gift" | "massgift" | "raid";

export type SoundCue = {
  kind: CueKind;
  /** how big it is for its own kind, 0–1 — length, and how much is layered on */
  size: number;
  /** where it sits on the whole ladder, 0–1 — loudness and reverb */
  power: number;
};

const FOLLOW_POWER = 0.08;

/** The slice of the ladder each kind owns. Mass gifts and raids share the top. */
const LADDER: Record<CueKind, readonly [number, number]> = {
  chatter: [FOLLOW_POWER, FOLLOW_POWER],
  follow: [FOLLOW_POWER, FOLLOW_POWER],
  cheer: [0.05, 0.15],
  bigcheer: [0.25, 0.4],
  sub: [0.45, 0.65],
  gift: [0.47, 0.67],
  massgift: [0.7, 0.95],
  raid: [0.75, 1],
};

/** A raid this large is as big as the sound gets. */
const RAID_FULL = 500;
/** So is a gift bomb this large. */
const BOMB_FULL = 100;

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
/** 1 → 0, `full` → 1, logarithmic: 10 → 20 viewers matters, 400 → 410 doesn't. */
const logScale = (n: number, full: number) => clamp01(Math.log(Math.max(1, n)) / Math.log(full));

export type CueSource = {
  type: AlertType;
  /** bits, raid viewers or gifted subs */
  amount?: number;
  /** sub plan 1–3; Prime counts as 1 */
  plan?: 1 | 2 | 3;
};

/** Welcomes and system notices return null — see sound.ts for why. */
export function cueFor(evt: CueSource): SoundCue | null {
  const n = evt.amount ?? 0;
  const plan = evt.plan ?? 1;
  let kind: CueKind;
  let size: number;

  switch (evt.type) {
    case "follow":
      // one size: merged follows are still a single banner and a single chime
      kind = "follow";
      size = 0;
      break;
    case "cheer":
      kind = "cheer";
      size = logScale(n, CONFIG.bigCheer);
      break;
    case "bigcheer":
      kind = "bigcheer";
      // a decade above the threshold is the ceiling
      size = logScale(n / CONFIG.bigCheer, 10);
      break;
    case "sub":
    case "gift":
      kind = evt.type;
      size = (plan - 1) / 2;
      break;
    case "massgift":
      kind = "massgift";
      size = clamp01(logScale(n, BOMB_FULL) + (plan - 1) * 0.1);
      break;
    case "raid":
      kind = "raid";
      size = logScale(n, RAID_FULL);
      break;
    default:
      return null;
  }

  const [lo, hi] = LADDER[kind];
  return { kind, size, power: lo + (hi - lo) * size };
}

/** Someone's first message of the stream. Only the ding source plays it, at the dock's ding volume. */
export const CHATTER_CUE: SoundCue = { kind: "chatter", size: 0, power: LADDER.chatter[0] };

/** Gain of the whole cue before the master volume. */
export function cueGain(cue: SoundCue): number {
  return 0.4 + 0.6 * cue.power;
}

/** How much of the cue is sent to the reverb — big events ring in a bigger room. */
export function cueWet(cue: SoundCue): number {
  return 0.1 + 0.35 * cue.power;
}

export type Voice = "bell" | "brass" | "boom" | "rise" | "crash";

/** One scheduled sound. `at` and `dur` are seconds from the start of the cue. */
export type Note = { v: Voice; f: number; at: number; dur: number; g: number };

const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

const PENTA = [0, 2, 4, 7, 9] as const;
/** The i-th step of a major pentatonic scale climbing from `root`. */
const penta = (root: number, i: number) => root + 12 * Math.floor(i / 5) + PENTA[i % 5]!;

/** Open fifths: no third, so it sits under the borrowed ♭VI / ♭VII chords. */
const open = (root: number) => [root, root + 7, root + 12];
/** The arrival chord — the major third on top is what makes it sound like a win. */
const full = (root: number) => [root, root + 7, root + 12, root + 16];

/** Tuned so the chime lands where it did before the ladder existed. */
const FOLLOW_BELL = 0.8;

const E5 = 76;
const A5 = 81;
const C4 = 60;
const D4 = 62;
const G3 = 55;

class Score {
  notes: Note[] = [];

  bell(midi: number, at: number, dur: number, g: number) {
    this.notes.push({ v: "bell", f: hz(midi), at, dur, g });
  }
  /** Bells one after another, swelling from g0 to g1. */
  run(midis: number[], at: number, step: number, dur: number, g0: number, g1 = g0) {
    midis.forEach((m, i) => {
      const k = midis.length > 1 ? i / (midis.length - 1) : 0;
      this.bell(m, at + i * step, dur, g0 + (g1 - g0) * k);
    });
  }
  brass(midis: number[], at: number, dur: number, g: number) {
    for (const m of midis) this.notes.push({ v: "brass", f: hz(m), at, dur, g });
  }
  boom(at: number, dur: number, g: number) {
    this.notes.push({ v: "boom", f: 150, at, dur, g });
  }
  rise(at: number, dur: number, g: number) {
    this.notes.push({ v: "rise", f: 300, at, dur, g });
  }
  crash(at: number, dur: number, g: number) {
    this.notes.push({ v: "crash", f: 4500, at, dur, g });
  }
  /** A scatter of bells that keeps climbing without ever reading as a scale. */
  rain(root: number, count: number, at: number, step: number, g: number) {
    for (let i = 0; i < count; i++) {
      const idx = ((i % 3) * 2 + Math.floor(i / 3)) % 10;
      this.bell(penta(root, idx), at + i * step, 0.7, g);
    }
  }
}

/** A bright rising triad with an octave shimmer — bells only, distinct from the paid alerts. */
function follow(s: Score) {
  s.bell(E5, 0, 0.38, FOLLOW_BELL);
  s.bell(E5 + 5, 0.12, 0.42, FOLLOW_BELL * 0.94);
  s.bell(E5 + 12, 0.24, 0.7, FOLLOW_BELL * 0.89);
  s.bell(E5 + 24, 0.25, 0.45, FOLLOW_BELL * 0.2);
}

/**
 * A doorbell: two bells a fourth apart, falling. Two notes falling, where the
 * follow chime is three rising, so the two can't be mistaken for each other
 * mid-fight. Pitched high enough to cut through game audio in headphones.
 */
function chatter(s: Score) {
  s.bell(A5 + 5, 0, 0.55, 0.85);
  s.bell(A5, 0.16, 0.7, 0.8);
}

/** Small bits: a coin or three. Short enough to survive a cheer train. */
function cheer(s: Score, size: number) {
  const coins = size >= 2 / 3 ? [83, 88, 92] : [83, 88];
  s.run(coins, 0, 0.08, 0.45, 0.5, 0.6);
}

/** A purse emptied on the table: a run up the scale that lands on a chord. */
function bigCheer(s: Score, size: number) {
  const count = 6 + Math.round(4 * size);
  const step = 0.065;
  s.run(
    Array.from({ length: count }, (_, i) => penta(E5, i)),
    0,
    step,
    0.4,
    0.24,
    0.34,
  );
  const land = count * step;
  // bells only, and kept light: brass is what a sub earns
  for (const m of [E5, E5 + 7, E5 + 12, E5 + 16]) s.bell(m, land, 1 + 0.25 * size, 0.26);
  s.boom(land, 0.5, 0.38);
  s.crash(land, 0.7, 0.13);
}

/**
 * Subs and single gifts. Each tier earns a longer wind-up into the same
 * arrival: tier 1 repeats the home chord, tier 2 steps up into it from ♭VII,
 * tier 3 gets a riser and the full ♭VI–♭VII–I.
 */
function fanfare(s: Score, root: number, size: number, t0: number) {
  if (size < 0.25) {
    const land = t0 + 0.36;
    s.boom(t0, 0.6, 0.8);
    s.brass(open(root), t0, 0.15, 0.26);
    s.brass(open(root), t0 + 0.18, 0.15, 0.26);
    s.brass(full(root), land, 1.6, 0.28);
    s.run([24, 28, 31].map((d) => root + d), land, 0.09, 0.9, 0.4);
    s.crash(land, 0.8, 0.16);
    return;
  }

  if (size < 0.75) {
    const land = t0 + 0.42;
    s.boom(t0, 0.6, 0.8);
    s.brass(open(root - 2), t0, 0.16, 0.2);
    s.brass(open(root - 2), t0 + 0.21, 0.16, 0.2);
    s.boom(land, 0.7, 0.9);
    s.brass(full(root), land, 2.15, 0.22);
    s.run([24, 28, 31, 36].map((d) => root + d), land, 0.085, 0.9, 0.35, 0.42);
    s.run([36, 40, 43].map((d) => root + d), land + 0.9, 0.085, 0.9, 0.28);
    s.crash(land, 1.1, 0.2);
    return;
  }

  const land = t0 + 1;
  s.rise(t0, 0.5, 0.25);
  s.boom(t0 + 0.5, 0.6, 0.75);
  s.brass(open(root - 4), t0 + 0.5, 0.2, 0.2);
  s.boom(t0 + 0.75, 0.6, 0.85);
  s.brass(open(root - 2), t0 + 0.75, 0.2, 0.2);
  s.boom(land, 0.9, 1);
  s.brass(full(root), land, 2.2, 0.22);
  s.brass(open(root + 12), land, 2.2, 0.12);
  s.run(
    Array.from({ length: 8 }, (_, i) => penta(root + 24, i)),
    land,
    0.075,
    0.9,
    0.32,
    0.44,
  );
  s.rain(root + 24, 8, land + 0.8, 0.09, 0.26);
  s.crash(land, 1.5, 0.24);
}

/** A gift is a sub with something handed down first. */
function gift(s: Score, size: number) {
  s.run([31, 28, 24].map((d) => D4 + d), 0, 0.07, 0.5, 0.4);
  fanfare(s, D4, size, 0.2);
}

/** Riser, a climb of chords that gets longer with the bomb, then bells raining down. */
function massGift(s: Score, size: number) {
  const root = D4;
  const lift = 0.7 + 0.4 * size;
  s.rise(0, lift, 0.3);

  const climb = size < 0.34 ? [-2] : size < 0.67 ? [-4, -2] : [-7, -4, -2];
  climb.forEach((step, i) => {
    const at = lift + i * 0.4;
    s.boom(at, 0.5, 0.7 + 0.1 * i);
    s.brass(open(root + step), at, 0.34, 0.2);
  });

  const land = lift + climb.length * 0.4;
  const hold = 2.6 + 0.9 * size;
  s.boom(land, 1, 1);
  s.crash(land, 1.2 + 0.8 * size, 0.25);
  s.brass(full(root), land, hold, 0.26);
  s.brass(open(root + 12), land, hold, 0.13);
  s.rain(root + 24, Math.round(8 + 14 * size), land, 0.085, 0.32);
}

/**
 * War drums closing in, then the gate opens. The three bells over the arrival
 * are the stacked fifths the raid sound has always had — G, D, A.
 */
function raid(s: Score, size: number) {
  const root = G3;
  const hits = 3 + Math.round(3 * size);
  let t = 0;
  let gap = 0.3;
  for (let i = 0; i < hits; i++) {
    s.boom(t, 0.35, 0.6 + (0.35 * i) / (hits - 1));
    t += gap;
    gap *= 0.84;
  }
  s.rise(0, t, 0.3);

  const climb = size < 0.34 ? [-2] : [-4, -2];
  climb.forEach((step, i) => {
    const at = t + i * 0.45;
    s.boom(at, 0.5, 0.85);
    s.brass(open(root + step), at, 0.4, 0.2);
  });

  const land = t + climb.length * 0.45;
  const hold = 2.6 + 1.2 * size;
  const call = [24, 31, 38].map((d) => root + d);

  s.boom(land, 1.2, 1);
  s.crash(land, 1.5 + size, 0.28);
  s.brass([root - 12], land, hold, 0.15);
  s.brass(full(root), land, hold, 0.19 + 0.05 * size);
  s.brass(open(root + 12), land, hold, 0.09 + 0.05 * size);
  s.run(call, land, 0.14, 1.2, 0.4);
  s.rain(root + 24, Math.round(6 + 18 * size), land + 0.45, 0.08, 0.26);

  if (size >= 0.34) {
    s.run(call.map((m) => m + 12), land + 0.9, 0.14, 1.2, 0.3);
  }
  // a big raid hits twice: the second strike lifts the whole chord an octave
  if (size >= 0.67) {
    s.boom(land + 0.9, 1.2, 1);
    s.crash(land + 0.9, 1.8, 0.24);
    s.brass(full(root + 12), land + 0.9, hold - 0.9, 0.14);
  }
}

export function compose(cue: SoundCue): Note[] {
  const s = new Score();
  switch (cue.kind) {
    case "chatter":
      chatter(s);
      break;
    case "follow":
      follow(s);
      break;
    case "cheer":
      cheer(s, cue.size);
      break;
    case "bigcheer":
      bigCheer(s, cue.size);
      break;
    case "sub":
      fanfare(s, C4, cue.size, 0);
      break;
    case "gift":
      gift(s, cue.size);
      break;
    case "massgift":
      massGift(s, cue.size);
      break;
    case "raid":
      raid(s, cue.size);
      break;
  }
  return s.notes;
}

/** Seconds until the last note has finished, before any reverb tail. */
export function length(notes: Note[]): number {
  return notes.reduce((end, n) => Math.max(end, n.at + n.dur), 0);
}
