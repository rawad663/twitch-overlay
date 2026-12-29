/**
 * Draws one frame of the hunt on the portrait stage. It owns only what is
 * decoration (particles, floating numbers, hearts); everything that matters is
 * in `Hunt`. The canvas is transparent: Rawad's camera and game show through.
 */
import { TIKTOK_STAGE } from "@/design/stage";
import { TUNING, type Cue, type Hunt } from "./hunt";
import { anchor, drawMonster, mix, type Ground } from "./monster";

type G = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const W = TIKTOK_STAGE.w;
const cl = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const ease = (t: number) => 1 - Math.pow(1 - cl(t), 3);
/** Like `ease`, but it overshoots a little and settles: for things that pop in. */
const pop = (t: number) => {
  const k = cl(t) - 1;
  return 1 + 2.7 * k * k * k + 1.7 * k * k;
};
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

export interface Palette {
  violet: string;
  deep: string;
  rune: string;
  cream: string;
  gain: string;
}
export interface Layout {
  cam: number;
  strip: number;
  game: number;
  bar: number;
}

/** Follower stars sit left of his face, under TikTok's own profile chip. */
const STAR_SPOTS = [[70, 190], [165, 165], [265, 205], [345, 160], [120, 265], [225, 290], [320, 255], [60, 340], [175, 365], [285, 345], [90, 430], [210, 445]] as const;
const MOON = { x: 930, y: 312, r: 74 };
/** Who just came in or followed: one at a time, top right above the moon, clear of his face. */
const NOTE = { right: W - 24, y: 186, px: 34, h: 52, seconds: 2.6 };
const GOLD = ["#fff6c8", "#ffc94f", "#e8952a", "#ff7d8e"];

const EVIL = ["#7a2ff2", "#a97bff", "#14062e"];
const SWEET = ["#ffe2ad", "#f9be7c", "#fff", "#ff7d8e"];

interface Bit { x: number; y: number; vx: number; vy: number; t: number; life: number; r: number; c: string }

export class Scene {
  private bits: Bit[] = [];
  private floats: { x: number; y: number; t: number; s: string; c: string; px: number }[] = [];
  private notes: { t: number; s: string; join: boolean }[] = [];
  private confetti = 0;
  private hearts: { x: number; y: number; t: number; s: number; c: string }[] = [];
  private owedHearts = 0;
  private flash = 0;
  private flashGold = false;
  private shake = 0;
  private T = 0;
  private dt = 0;
  /** 0 while Boba is out, 1 while his twin is. Everything tinted by it changes slowly. */
  private mood = 1;
  private moonShown = 0;
  private hpShown = 1;
  private hpLag = 1;
  private rings: { x: number; y: number; t: number; r: number; c: string }[] = [];
  private motes: { x: number; y: number; t: number; life: number; evil: boolean; s: number }[] = [];
  private dust = Array.from({ length: 26 }, () => ({ x: rnd(0, W), y: rnd(0, 1), r: rnd(1, 2.8), p: rnd(0, 6) }));
  private d: Ground;

  constructor(private g: G, private c: Palette, private at: Layout, private backdrop: boolean) {
    this.d = { top: at.cam, y: at.cam + at.strip - 62, bottom: at.cam + at.strip, w: W };
  }

  /* ── small drawing helpers ── */

  private font(px: number, w = 700, f = "Rajdhani") {
    this.g.font = `${w} ${px}px "${f}",sans-serif`;
  }
  private text(s: string, x: number, y: number, px: number, col: string, al: CanvasTextAlign = "left", max = W - 20, f = "Rajdhani") {
    const g = this.g;
    this.font(px, 700, f);
    g.textAlign = al;
    g.lineJoin = "round";
    g.lineWidth = px * 0.16;
    g.strokeStyle = "rgba(8,4,18,.8)";
    g.strokeText(s, x, y, max);
    g.fillStyle = col;
    g.fillText(s, x, y, max);
  }
  /** `roundRect` is too new for LIVE Studio's browser. */
  private box(x: number, y: number, w: number, h: number, r: number, col: string) {
    const g = this.g;
    const q = Math.min(r, w / 2, h / 2);
    g.beginPath();
    g.moveTo(x + q, y);
    g.arcTo(x + w, y, x + w, y + h, q);
    g.arcTo(x + w, y + h, x, y + h, q);
    g.arcTo(x, y + h, x, y, q);
    g.arcTo(x, y, x + w, y, q);
    g.fillStyle = col;
    g.fill();
  }
  private disc(x: number, y: number, r: number, col: string) {
    this.g.beginPath();
    this.g.arc(x, y, Math.max(0, r), 0, TAU);
    this.g.fillStyle = col;
    this.g.fill();
  }
  private burst(x: number, y: number, n: number, cols: string[], power = 520) {
    for (let i = 0; i < n && this.bits.length < 260; i++) {
      const a = rnd(0, TAU);
      const v = rnd(power * 0.2, power);
      this.bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 160, t: 0, life: rnd(0.5, 1.2), r: rnd(4, 12), c: cols[i % cols.length]! });
    }
  }

  /* ── one-off moments ── */

  private take(cue: Cue) {
    const { violet, rune, cream, gain } = this.c;
    const mid = this.d.y - 85;
    switch (cue.k) {
      case "join":
        this.note(cue.more ? `${cue.name} and ${cue.more} more entered the hunt` : `${cue.name} entered the hunt`, true);
        break;
      case "hit":
        this.rings.push({ x: cue.x, y: mid, t: 0, r: cue.crit || cue.gift ? 210 : 140, c: cue.gift ? gain : "#fff" });
        this.burst(cue.x, mid, cue.crit || cue.gift ? 26 : 12, cue.gift ? [gain, cream] : [violet, rune, cream]);
        if (cue.crit || cue.gift) this.shake = 0.4;
        this.floats.push({ x: cue.x + rnd(-40, 40), y: mid - 80, t: 0, s: `${cue.crit ? "CRIT " : ""}${cue.dmg * 137}`, c: cue.gift ? gain : cue.crit ? "#fff" : rune, px: cue.crit || cue.gift ? 78 : 58 });
        break;
      case "miss":
        this.floats.push({ x: cue.x, y: mid - 120, t: 0, s: "MISS", c: cream, px: 58 });
        break;
      case "death":
        this.shake = 0.6;
        this.burst(cue.x, mid, cue.boss ? 130 : 80, [violet, rune, cream], 900);
        break;
      case "follow":
        this.flash = 1;
        this.flashGold = false;
        this.note(`${cue.name} joined the stars`, false);
        break;
      case "share":
        this.note(`${cue.name} called for backup`, false);
        break;
      case "likes":
        this.owedHearts = Math.min(40, this.owedHearts + Math.ceil(Math.min(cue.count, 15)));
        break;
      case "poof":
        this.rings.push({ x: cue.x, y: mid, t: 0, r: 330, c: cue.evil ? rune : "#ffe2ad" }, { x: cue.x, y: mid, t: -0.12, r: 230, c: "#fff" });
        this.burst(cue.x, mid, 46, cue.evil ? EVIL : SWEET, 620);
        break;
      case "gift":
        this.rings.push({ x: cue.x, y: mid, t: 0, r: cue.big ? 360 : 240, c: gain });
        this.burst(cue.x, mid - 40, cue.big ? 70 : 30, GOLD, cue.big ? 760 : 520);
        this.shake = cue.big ? 0.5 : 0.3;
        if (cue.big) {
          this.flash = 1;
          this.flashGold = true;
          this.confetti = 4;
        }
        break;
      case "slam":
        this.shake = 0.5;
        break;
    }
  }

  private note(s: string, join: boolean) {
    // In a rush the arrivals give way: a follow or a share is always shown.
    if (this.notes.length > 3) {
      const i = this.notes.findIndex((n, k) => k > 0 && n.join);
      if (i > 0) this.notes.splice(i, 1);
      else if (join) return;
    }
    this.notes.push({ t: 0, s, join });
  }

  /* ── the frame ── */

  draw(h: Hunt, dt: number) {
    const g = this.g;
    this.T += dt;
    for (const cue of h.cues) this.take(cue);
    h.cues = [];

    g.clearRect(0, 0, W, TIKTOK_STAGE.h);
    g.save();
    if (this.backdrop) this.standIns();
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt);
      g.translate(rnd(-7, 7) * this.shake, rnd(-7, 7) * this.shake);
    }
    this.dt = dt;
    const m = h.monster;
    if (m) this.mood += ((m.evil ? 1 : 0) - this.mood) * (1 - Math.exp(-dt * 1.6));
    this.moonShown += (h.moon - this.moonShown) * (1 - Math.exp(-dt * 3));
    this.sky(h);
    this.stripBack(h);
    const mark = drawMonster(g, h, this.d, this.T);
    // A puff of dust where he lands.
    if (mark && mark.landed === mark.landed) for (let i = 0; i < 7; i++) this.bits.push({ x: mark.landed + rnd(-70, 70), y: this.d.y + rnd(-4, 4), vx: rnd(-150, 150), vy: rnd(-190, -110), t: 0, life: rnd(0.3, 0.55), r: rnd(4, 9), c: "rgba(214,196,255,.55)" });
    this.barRow(h);
    this.effects(h, dt);
    this.bubble(h);
    this.voteCard(h);
    g.restore();
  }

  /** Flat stand-ins for the camera and the game, for testing in a browser. */
  private standIns() {
    const g = this.g;
    const { cam, strip, game } = this.at;
    g.fillStyle = "#05030a";
    g.fillRect(0, 0, W, TIKTOK_STAGE.h);
    g.fillStyle = "#2b2140";
    g.fillRect(0, 0, W, cam);
    this.disc(W / 2, cam - 270, 100, "#4a3d66");
    this.box(W / 2 - 210, cam - 150, 420, 300, 120, "#4a3d66");
    g.fillStyle = "#26302c";
    g.fillRect(0, cam + strip, W, game);
    this.text("Camera", W / 2, cam - 250, 40, "#cbbfe0", "center");
    this.text("Game", W / 2, cam + strip + game / 2, 40, "#cbbfe0", "center");
  }

  private sky(h: Hunt) {
    const g = this.g;
    const { violet, rune, cream, gain } = this.c;
    for (const s of this.dust) {
      g.globalAlpha = 0.3 + 0.3 * Math.sin(this.T * 1.4 + s.p);
      this.disc((s.x + this.T * 6) % W, 140 + s.y * (this.at.cam - 160), s.r, cream);
    }
    g.globalAlpha = 1;

    const n = h.stars.length;
    if (n) {
      g.strokeStyle = "rgba(169,123,255,.35)";
      g.lineWidth = 2;
      g.beginPath();
      h.stars.forEach((_, i) => (i ? g.lineTo(STAR_SPOTS[i]![0], STAR_SPOTS[i]![1]) : g.moveTo(STAR_SPOTS[i]![0], STAR_SPOTS[i]![1])));
      g.stroke();
      h.stars.forEach((name, i) => {
        const [x, y] = STAR_SPOTS[i]!;
        this.disc(x, y, 7 + Math.sin(this.T * 3 + i) * 2, "#fffbf2");
        // Only the newest names are written out: twelve would bury his face.
        if (i >= n - 3) this.text(name, x + 14, y + 32, 28, cream);
      });
    }

    const { x, y, r } = MOON;
    const full = !!h.monster && h.monster.evil;
    const glow = g.createRadialGradient(x, y, r * 0.7, x, y, r * 2.1);
    glow.addColorStop(0, full ? "rgba(232,163,61,.55)" : "rgba(122,47,242,.5)");
    glow.addColorStop(1, "rgba(122,47,242,0)");
    g.fillStyle = glow;
    g.fillRect(x - 175, y - 175, 350, 350);
    this.disc(x, y, r, "#22123f");
    g.save();
    g.beginPath();
    g.arc(x, y, r, 0, TAU);
    g.clip();
    const level = y + r - this.moonShown * r * 2;
    g.beginPath();
    g.moveTo(x - r, y + r);
    for (let i = 0; i <= 20; i++) g.lineTo(x - r + (i * r) / 10, level + Math.sin(i * 0.7 + this.T * 1.6) * 4);
    g.lineTo(x + r, y + r);
    g.fillStyle = full ? "#ffe2ad" : "#e9e0ff";
    g.fill();
    this.disc(x - r * 0.35, y - r * 0.4, r * 0.5, "rgba(255,255,255,.07)");
    for (const [a, b, q] of [[-30, -25, 17], [24, 8, 23], [-14, 38, 12], [38, -38, 9]] as const) this.disc(x + a, y + b, q, "rgba(61,15,138,.18)");
    g.restore();
    g.beginPath();
    g.arc(x, y, r + 5, 0, TAU);
    g.strokeStyle = full ? gain : rune;
    g.lineWidth = 4;
    g.stroke();
    this.text(full ? "Hits drain the moon" : "Likes fill the moon", x, y + 116, 29, cream, "center", 280);

    if (h.curse) this.curse(h);
    g.strokeStyle = violet;
    g.lineWidth = 8;
    g.strokeRect(4, 4, W - 8, this.at.cam - 4);
  }

  private curse(h: Hunt) {
    const g = this.g;
    const c = h.curse!;
    g.globalAlpha = cl(c.left);
    if (c.kind === "webs") {
      g.strokeStyle = "rgba(243,238,228,.75)";
      g.lineWidth = 4;
      for (const [x, y, s] of [[0, 130, 1], [W, 130, -1]] as const) {
        const p = (i: number, q: number, k = 1) => [x + s * Math.cos((i / 10) * Math.PI) * q * k, y + Math.sin((i / 10) * Math.PI) * q * k] as const;
        g.beginPath();
        for (let i = 0; i <= 5; i++) {
          g.moveTo(x, y);
          g.lineTo(...p(i, 380));
        }
        for (let k = 1; k < 6; k++) {
          g.moveTo(...p(0, k * 70));
          for (let i = 1; i <= 5; i++) g.quadraticCurveTo(...p(i - 0.5, k * 70, 0.86), ...p(i, k * 70));
        }
        g.stroke();
      }
      const sx = 290;
      const sy = 330 + Math.sin(this.T * 1.5) * 70;
      g.beginPath();
      g.moveTo(sx, 130);
      g.lineTo(sx, sy);
      g.stroke();
      g.strokeStyle = "#0b0616";
      g.lineWidth = 7;
      g.beginPath();
      for (const s of [-1, 1])
        for (let k = 0; k < 4; k++) {
          g.moveTo(sx, sy + 20);
          g.quadraticCurveTo(sx + s * 50, sy - 20 + k * 18, sx + s * 58, sy + 20 + k * 20);
        }
      g.stroke();
      this.disc(sx, sy + 22, 30, "#0b0616");
      this.disc(sx - 10, sy + 26, 5, "#fff");
      this.disc(sx + 10, sy + 26, 5, "#fff");
    } else {
      const age = 30 - c.left;
      g.fillStyle = "rgba(138,53,255,.82)";
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(0, 150);
      for (let i = 0; i < 12; i++) {
        const x = i * 90;
        const len = 150 + Math.min(age * (14 + ((i * 37) % 23)), 60 + ((i * 71) % 190)) + Math.sin(this.T * 2 + i) * 8;
        g.lineTo(x + 12, 150);
        g.lineTo(x + 18, len);
        g.arc(x + 42, len, 24, Math.PI, 0, true);
        g.lineTo(x + 72, 150);
      }
      g.lineTo(W, 150);
      g.lineTo(W, 0);
      g.fill();
    }
    g.globalAlpha = 1;
    if (30 - c.left < 4) this.text("Chat's curse", W / 2, 215, 60, "#fff", "center");
  }

  private stripBack(h: Hunt) {
    const g = this.g;
    const { top, bottom, y } = this.d;
    const { violet, rune, cream } = this.c;
    const mood = this.mood;
    // Dusk while Boba is out, the dead of night for his twin.
    const sky = g.createLinearGradient(0, top, 0, bottom);
    sky.addColorStop(0, mix(0x1d0f45, 0x0a0416, mood));
    sky.addColorStop(1, mix(0x6a37ad, 0x2c1160, mood));
    g.fillStyle = sky;
    g.fillRect(0, top, W, bottom - top);
    const glow = g.createRadialGradient(W / 2, y + 30, 0, W / 2, y + 30, 640);
    glow.addColorStop(0, mix(0xffa986, 0x7a2ff2, mood, 0.34));
    glow.addColorStop(1, mix(0xffa986, 0x7a2ff2, mood, 0));
    g.fillStyle = glow;
    g.fillRect(0, top, W, bottom - top);

    for (const [speed, tall, wide, good, evil] of [[1, 100, 250, 0x3b1d72, 0x1c0b3d], [2.5, 66, 180, 0x2a1358, 0x12072b]] as const) {
      const shift = (this.T * speed) % wide;
      const first = Math.floor((this.T * speed) / wide);
      g.fillStyle = mix(good, evil, mood);
      g.beginPath();
      g.moveTo(-wide - shift, bottom);
      g.lineTo(-wide - shift, y + 10);
      for (let i = -1; i < W / wide + 2; i++) {
        const id = Math.abs(i + first);
        g.quadraticCurveTo(i * wide - shift + wide / 2, y + 10 - tall * (1.1 + ((id * id * 13) % 37) / 40), (i + 1) * wide - shift, y + 10);
      }
      g.lineTo(W + wide, bottom);
      g.fill();
    }
    // Fireflies keep Boba company. They leave when he does.
    for (let i = 0; i < 7 && mood < 0.98; i++) {
      const x = (((i * 197 + this.T * (i % 2 ? 13 : -9)) % W) + W) % W;
      const fy = top + 34 + ((i * 71) % 110) + Math.sin(this.T * 1.3 + i) * 14;
      g.globalAlpha = (1 - mood) * (0.45 + 0.45 * Math.sin(this.T * 2.1 + i * 2));
      this.disc(x, fy, 11, "rgba(255,236,150,.3)");
      this.disc(x, fy, 3.5, "#fff3c4");
    }
    g.globalAlpha = 1;

    g.fillStyle = mix(0x1a0b38, 0x0b0418, mood);
    g.beginPath();
    g.moveTo(0, bottom);
    for (let x = 0; x <= W; x += 60) g.lineTo(x, y - 4 + Math.sin(x * 0.02) * 7);
    g.lineTo(W, bottom);
    g.fill();
    g.strokeStyle = mix(0xffc9a8, 0xa97bff, mood, 0.4);
    g.lineWidth = 3;
    g.beginPath();
    for (let x = 0; x <= W; x += 60) g.lineTo(x, y - 4 + Math.sin(x * 0.02) * 7);
    g.stroke();
    const mist = g.createLinearGradient(0, y - 70, 0, y + 6);
    mist.addColorStop(0, mix(0xffd9c2, 0x8a5cff, mood, 0));
    mist.addColorStop(1, mix(0xffd9c2, 0x8a5cff, mood, 0.16));
    g.fillStyle = mist;
    g.fillRect(0, y - 70, W, 76);
    g.fillStyle = violet;
    g.fillRect(0, top, W, 4);
    g.fillRect(0, bottom - 4, W, 4);

    const m = h.monster;
    if (h.gift && m) this.thankYou(h);
    else if (h.thanks && m && !m.dead) this.thankRow(h.thanks);
    else if (m && !m.dead) {
      this.text(!m.evil ? "Boba" : m.boss ? "Big Evil Boba" : "Evil Boba", 28, bottom - 14, 40, cream, "left", 220);
      // The bar drains smoothly, and a pale chunk shows what the last hit took.
      const hp = m.evil ? cl(m.hp / m.max) : 0;
      this.hpShown += (hp - this.hpShown) * (1 - Math.exp(-this.dt * 12));
      this.hpLag = hp > this.hpLag ? hp : Math.max(hp, this.hpLag - this.dt * 0.22);
      if (m.evil) {
        this.box(260, bottom - 43, 350, 30, 15, "#07030f");
        if (this.hpLag > 0.02) this.box(263, bottom - 40, 344 * this.hpLag, 24, 12, "rgba(255,255,255,.75)");
        if (this.hpShown > 0.02) {
          const fill = g.createLinearGradient(0, bottom - 40, 0, bottom - 16);
          fill.addColorStop(0, "#d2b8ff");
          fill.addColorStop(0.5, rune);
          fill.addColorStop(1, violet);
          this.box(263, bottom - 40, 344 * this.hpShown, 24, 12, fill as unknown as string);
        }
      }
      this.text(m.evil ? "Type anything to save Boba" : "Type anything to feed him", W - 28, bottom - 14, 40, "#fff", "right", 410);
    }
  }

  /** A small gift: the bottom row of the strip turns gold for a moment. */
  private thankRow({ name, t }: { name: string; t: number }) {
    const g = this.g;
    const { top, bottom } = this.d;
    const k = ease(t * 4) * ease((TUNING.thanksSeconds - t) * 4);
    g.save();
    g.beginPath();
    g.rect(0, top, W, bottom - top);
    g.clip();
    g.translate(0, (1 - k) * 60);
    const gold = g.createLinearGradient(0, bottom - 54, 0, bottom);
    gold.addColorStop(0, "#ffe08a");
    gold.addColorStop(1, "#e8952a");
    g.fillStyle = gold;
    g.fillRect(0, bottom - 54, W, 54);
    // A glint runs along it once.
    const x = -200 + (t / TUNING.thanksSeconds) * (W + 500);
    g.fillStyle = "rgba(255,255,255,.4)";
    g.beginPath();
    g.moveTo(x, bottom);
    g.lineTo(x + 30, bottom - 54);
    g.lineTo(x + 90, bottom - 54);
    g.lineTo(x + 60, bottom);
    g.fill();
    this.font(42);
    g.textAlign = "center";
    g.fillStyle = "#2a1005";
    g.fillText(`Thank you, ${name}!`, W / 2, bottom - 14, W - 60);
    g.restore();
  }

  /** 50 coins or more: the whole strip is theirs while he reacts beside it. */
  private thankYou(h: Hunt) {
    const g = this.g;
    const gift = h.gift!;
    const m = h.monster!;
    const { top, bottom } = this.d;
    const k = ease((m.t - 0.25) * 2.5) * ease((m.dur - m.t) * 2.5);
    if (k <= 0) return;
    const dark = gift.evil && !gift.big;
    const left = m.toX < W / 2;
    g.save();
    g.beginPath();
    g.rect(0, top + 4, W, bottom - top - 8);
    g.clip();
    g.globalAlpha = k;
    const back = g.createLinearGradient(0, top, 0, bottom);
    back.addColorStop(0, dark ? "#1c0b3d" : "#8a3d12");
    back.addColorStop(1, dark ? "#4c17a8" : "#e8952a");
    g.fillStyle = back;
    g.fillRect(0, top, W, bottom - top);
    // Slow rays from behind him.
    g.fillStyle = dark ? "rgba(169,123,255,.16)" : "rgba(255,240,168,.2)";
    const cx = m.toX;
    const cy = this.d.y - 90;
    const rays = gift.big ? 14 : 9;
    for (let i = 0; i < rays; i++) {
      const a = (i / rays) * TAU + this.T * 0.12;
      g.beginPath();
      g.moveTo(cx, cy);
      g.lineTo(cx + Math.cos(a) * 1200, cy + Math.sin(a) * 1200);
      g.lineTo(cx + Math.cos(a + TAU / rays / 2) * 1200, cy + Math.sin(a + TAU / rays / 2) * 1200);
      g.fill();
    }
    const room = 730;
    const x = left ? W - 30 - room / 2 : 30 + room / 2;
    const slide = (1 - k) * (left ? 90 : -90);
    // Shrunk to fit rather than squeezed: long names stay readable.
    let px = gift.big ? 100 : 88;
    this.font(px, 700, "Barlow Condensed");
    px = Math.min(px, (px * room) / g.measureText(gift.title).width);
    this.text(gift.title, x + slide, top + 122, px, dark ? "#ffe08a" : "#fff", "center", room, "Barlow Condensed");
    this.text(gift.under, x + slide * 1.6, top + 184, 42, "#fff6e0", "center", room);
    g.restore();
  }

  private barRow(h: Hunt) {
    const y = this.d.bottom + this.at.game;
    const g = this.g;
    g.fillStyle = this.c.violet;
    g.fillRect(0, y, W, this.at.bar);
    this.text(h.followers === null ? "Follow and join the stars" : `${h.followers.toLocaleString("en-US")} followers`, 30, y + 57, 50, "#fff", "left", 520);
    this.text(h.lastKill || (h.monster && !h.monster.evil ? "Boba is safe. For now." : "Boba needs saving"), W - 30, y + 55, 38, this.c.cream, "right", 470);
  }

  private bubble(h: Hunt) {
    const b = h.bubble;
    const m = h.monster;
    if (!b || !m || m.dead) return;
    const g = this.g;
    const a = anchor(m, this.d);
    this.font(40);
    const w = Math.min(900, g.measureText(b.text).width + 48);
    const cx = m.act === "corner" ? m.x : a.x;
    const x = cl(cx - w / 2, 16, W - 16 - w);
    const y = a.head - 88;
    const tip = cl(cx, x + 40, x + w - 40);
    const k = pop(b.t * 4.5);
    g.save();
    g.globalAlpha = cl((b.dur - b.t) * 5);
    g.translate(tip, y + 88);
    g.scale(k, k);
    g.rotate((1 - cl(b.t * 4.5)) * -0.07);
    g.translate(-tip, -y - 88);
    const shape = (dy: number, col: string) => {
      this.box(x, y + dy, w, 66, 21, col);
      g.beginPath();
      g.moveTo(tip - 16, y + 62 + dy);
      g.lineTo(tip, y + 88 + dy);
      g.lineTo(tip + 16, y + 62 + dy);
      g.fill();
    };
    shape(7, "rgba(8,4,18,.38)");
    shape(0, m.evil ? "#efe6ff" : "#fff6e9");
    g.fillStyle = "#1d0b43";
    g.textAlign = "left";
    this.font(40);
    g.fillText(b.text, x + 24, y + 47, w - 48);
    g.restore();
  }

  private voteCard(h: Hunt) {
    const v = h.vote;
    if (!v) return;
    const g = this.g;
    const { violet, cream } = this.c;
    // Top of the game: over the camera it would cover his face, over the strip the monster.
    const y = this.d.bottom + 14;
    const bet = v.kind === "bet";
    if (v.phase === "result") {
      this.box(20, y, W - 40, 96, 20, violet);
      this.text(v.result, W / 2, y + 64, 50, "#fff", "center", W - 90);
      return;
    }
    if (v.phase === "locked") {
      this.box(20, y, W - 40, 62, 18, "rgba(10,6,18,.85)");
      this.text(`Bets are in:  ${v.a} he lives,  ${v.b} he dies`, W / 2, y + 44, 40, cream, "center", W - 90);
      return;
    }
    const left = Math.ceil((bet ? 30 : 25) - v.p);
    this.box(20, y, W - 40, 150, 20, "rgba(10,6,18,.9)");
    this.text(bet ? "Next boss: does he survive?" : "Curse him! Pick one", 44, y + 56, 48, "#fff", "left", 820);
    this.text(`${left}s`, W - 44, y + 56, 48, cream, "right");
    const w = (W - 80) * cl((v.a + 1) / (v.a + v.b + 2), 0.3, 0.7);
    this.box(34, y + 76, w, 60, 12, violet);
    this.box(46 + w, y + 76, W - 80 - w, 60, 12, "#a3425a");
    g.globalAlpha = 1;
    this.text(`Type 1: ${bet ? "lives" : "cobwebs"}  ${v.a}`, 54, y + 120, 42, "#fff", "left", w - 40);
    this.text(`${v.b}  Type 2: ${bet ? "dies" : "slime"}`, W - 54, y + 120, 42, "#fff", "right", W - 120 - w);
  }

  private effects(h: Hunt, dt: number) {
    const g = this.g;
    const { violet, rune, cream, gain, deep } = this.c;
    const d = this.d;
    const m = h.monster;

    const n = this.notes[0];
    if (n) {
      n.t += dt;
      // Hurry along when others are waiting.
      const secs = this.notes.length > 1 ? NOTE.seconds * 0.65 : NOTE.seconds;
      const k = ease(n.t * 3.5) * ease((secs - n.t) * 4);
      this.font(NOTE.px);
      const w = Math.min(600, g.measureText(n.s).width + 44);
      g.save();
      g.globalAlpha = k;
      g.translate((1 - k) * 60, 0);
      this.box(NOTE.right - w, NOTE.y - NOTE.h / 2, w, NOTE.h, NOTE.h / 2, violet);
      g.textAlign = "center";
      g.fillStyle = "#fff";
      this.font(NOTE.px);
      g.fillText(n.s, NOTE.right - w / 2, NOTE.y + 11, w - 36);
      g.restore();
      if (n.t >= secs) this.notes.shift();
    }

    // Gold drifting down the strip after a big gift.
    if (this.confetti > 0) {
      this.confetti -= dt;
      if (Math.random() < dt * 26 && this.bits.length < 260) this.bits.push({ x: rnd(0, W), y: d.top + 8, vx: rnd(-60, 60), vy: rnd(-40, 40), t: 0, life: rnd(0.5, 0.75), r: rnd(4, 8), c: GOLD[Math.floor(rnd(0, GOLD.length))]! });
    }

    // Nothing flies across a thank-you. What was thrown still counts.
    for (const a of h.gift ? [] : h.arrows) {
      const to = m ? anchor(m, d) : { x: W / 2, y: d.y - 75 };
      const s = a.from === "left" ? 1 : -1;
      const x0 = s > 0 ? -60 : W + 60;
      const p = cl(a.t);
      const y0 = d.y - 75;
      const x = x0 + (to.x - x0) * p;
      const y = y0 + (to.y - y0) * p - Math.sin(p * Math.PI) * 95;
      const col = a.gift ? gain : cream;
      if (a.treat) {
        // A tapioca pearl, thrown the way the arrows fly.
        this.disc(x, y, a.gift ? 30 : 22, cream);
        this.disc(x, y, a.gift ? 25 : 17, a.gift ? gain : "#6e3a26");
        this.disc(x - 6, y - 7, 5, "#fff");
        this.text(a.name, cl(x - s * 40, 130, W - 130), y - 34, 44, "#fff", "center", 380);
        continue;
      }
      g.save();
      g.translate(x, y);
      g.scale(s, 1);
      g.rotate(-Math.cos(p * Math.PI) * 0.5);
      g.lineCap = "round";
      g.strokeStyle = a.gift ? "rgba(232,163,61,.6)" : "rgba(169,123,255,.6)";
      g.lineWidth = a.gift ? 34 : 20;
      g.beginPath();
      g.moveTo(-170, 0);
      g.lineTo(-20, 0);
      g.stroke();
      g.strokeStyle = col;
      g.lineWidth = 9;
      g.beginPath();
      g.moveTo(-100, 0);
      g.lineTo(20, 0);
      g.stroke();
      g.fillStyle = "#fff";
      g.beginPath();
      g.moveTo(54, 0);
      g.lineTo(12, -20);
      g.lineTo(12, 20);
      g.fill();
      g.restore();
      this.text(a.name, cl(x - s * 70, 130, W - 130), y - 34, 44, "#fff", "center", 380);
    }

    // The air around him: dark wisps off the evil one, sparkles off Boba.
    if (m && !m.dead && m.x > 0 && m.x < W && Math.random() < dt * (m.evil ? 3 : 2)) this.motes.push({ x: m.x + rnd(-95, 95), y: d.y - rnd(20, 210), t: 0, life: rnd(1.1, 1.9), evil: m.evil, s: rnd(0.6, 1.2) });
    this.motes = this.motes.filter((q) => (q.t += dt) < q.life);
    for (const q of this.motes) {
      const p = q.t / q.life;
      const y = q.y - p * (q.evil ? 70 : 40);
      g.globalAlpha = Math.sin(p * Math.PI) * (q.evil ? 0.3 : 0.9);
      if (q.evil) this.disc(q.x + Math.sin(p * 5 + q.s * 9) * 12, y, (9 + p * 14) * q.s, "#2a0d66");
      else {
        const r = 11 * q.s * Math.sin(p * Math.PI);
        g.fillStyle = "#fff3c4";
        g.beginPath();
        for (let i = 0; i < 8; i++) {
          const a = (i * Math.PI) / 4 + p * 1.5;
          g.lineTo(q.x + Math.cos(a) * (i % 2 ? r * 0.3 : r), y + Math.sin(a) * (i % 2 ? r * 0.3 : r));
        }
        g.fill();
      }
    }
    g.globalAlpha = 1;

    this.rings = this.rings.filter((q) => (q.t += dt) < 0.5);
    for (const q of this.rings) {
      if (q.t < 0) continue;
      const p = ease(q.t / 0.5);
      g.globalAlpha = 1 - p;
      g.strokeStyle = q.c;
      g.lineWidth = 16 * (1 - p) + 2;
      g.beginPath();
      g.arc(q.x, q.y, q.r * p, 0, TAU);
      g.stroke();
    }
    g.globalAlpha = 1;

    this.bits = this.bits.filter((b) => (b.t += dt) < b.life);
    for (const b of this.bits) {
      b.vy += 900 * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      g.globalAlpha = 1 - b.t / b.life;
      this.disc(b.x, b.y, b.r, b.c);
    }
    g.globalAlpha = 1;

    this.floats = this.floats.filter((f) => (f.t += dt) < 1.3);
    for (const f of this.floats) {
      g.globalAlpha = cl((1.3 - f.t) * 3);
      this.text(f.s, cl(f.x, 180, W - 180), f.y - ease(f.t) * 110, Math.max(8, f.px * pop(f.t * 4.5)), f.c, "center", 500, "Barlow Condensed");
    }
    g.globalAlpha = 1;

    if (h.portal > 0) {
      const k = ease((14 - h.portal) * 1.5) * cl(h.portal * 2);
      const cy = (d.top + d.bottom) / 2 - 8;
      g.save();
      g.translate(150, cy);
      g.scale(k, k);
      const rings = ["#fff", "#e0ccff", rune, violet, "#5b22c4", deep];
      for (let i = 6; i > 0; i--) {
        g.beginPath();
        g.ellipse(0, 0, i * 17, i * 18 + Math.sin(this.T * 5 + i) * 4, Math.sin(this.T * 2 + i) * 0.09, 0, TAU);
        g.fillStyle = rings[i - 1]!;
        g.fill();
      }
      g.restore();
      g.globalAlpha = k;
      this.text("The hunt continues on Twitch", 285, cy - 42, 58, "#fff", "left", 770);
      this.text("rawad663", 285, cy + 32, 74, "#d9c3ff", "left", 770, "Barlow Condensed");
      this.text(h.settings.portalLine, 285, cy + 88, 44, cream, "left", 770);
      g.globalAlpha = 1;
    }

    if (this.owedHearts >= 1 && Math.random() < dt * 22) {
      this.owedHearts--;
      this.hearts.push({ x: rnd(900, 1030), y: d.bottom + this.at.game + this.at.bar, t: 0, s: rnd(0.7, 1.3), c: ["#ff5f8f", rune, "#fff"][Math.floor(rnd(0, 3))]! });
    }
    // Each like flies into the moon, or into Evil Boba, who can't stand it.
    const goal = m && m.evil && !m.dead ? { x: cl(m.x, 60, W - 60), y: d.y - 90 } : MOON;
    this.hearts = this.hearts.filter((q) => (q.t += dt * 0.7) < 1);
    for (const q of this.hearts) {
      const p = q.t * q.t;
      const x = q.x + (goal.x - q.x) * p + Math.sin(q.t * 9 + q.s * 9) * 24 * (1 - q.t);
      const y = q.y + (goal.y - q.y) * p;
      const s = q.s * (1 - p * 0.6);
      g.globalAlpha = cl((1 - q.t) * 5);
      g.save();
      g.translate(x, y);
      g.scale(s, s);
      g.beginPath();
      g.moveTo(0, 24);
      g.bezierCurveTo(-52, -10, -24, -44, 0, -18);
      g.bezierCurveTo(24, -44, 52, -10, 0, 24);
      g.fillStyle = q.c;
      g.fill();
      g.restore();
    }
    g.globalAlpha = 1;

    if (this.flash > 0) {
      this.flash -= dt * 1.1;
      g.globalAlpha = cl(this.flash);
      g.strokeStyle = this.flashGold ? gain : rune;
      g.lineWidth = 44;
      g.strokeRect(0, 0, W, d.bottom + this.at.game + this.at.bar);
      g.globalAlpha = 1;
    }
  }
}
