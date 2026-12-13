import { CONFIG } from "@/config/config";
import { STAGE_H, STAGE_W } from "@/design/stage";
import { twemojiName, type BalloonGlyph } from "../chat/emotes";

export type Balloon = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** frames to wait before it appears — 0 for chat emoji, staggered for a `!balloons` burst */
  delay: number;
  sway: number;
  swaySp: number;
  swayAmp: number;
  life: number;
  max: number;
  size: number;
  rot: number;
  spin: number;
  glyph: BalloonGlyph;
};

/** One divine orb from `!rain` — falls from above the stage and is gone once it clears the bottom. */
export type Drop = {
  x: number;
  y: number;
  vy: number;
  /** frames to wait before it starts falling, so a storm arrives over a second or so */
  delay: number;
  sway: number;
  swaySp: number;
  swayAmp: number;
  life: number;
  size: number;
  rot: number;
  spin: number;
};

type ImageSlot = HTMLImageElement | "loading" | "fail";

export const DIVINE_URL = `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/fun/divine-orb.png`;
const DROP_GRAVITY = 0.09;
const DROP_TERMINAL = 11;

/**
 * Glyph balloons, and `!rain`'s divine orbs falling the other way. Own canvas + rAF, separate from the starfield — HUD has no
 * scene canvas, and the sky canvas must stay the first `<canvas>` so verify
 * and the chill camera-hole check keep sampling the starfield, not this layer.
 */
export class BalloonField {
  balloons: Balloon[] = [];
  drops: Drop[] = [];

  private ctx: CanvasRenderingContext2D | null = null;
  private raf: number | null = null;
  private paused = false;
  private images = new Map<string, ImageSlot>();

  spawn(glyphs: readonly BalloonGlyph[]) {
    if (!glyphs.length) return;
    for (const glyph of glyphs.slice(0, CONFIG.balloonPerMessage)) {
      this.balloons.push(this.make(glyph));
      this.prefetch(glyph);
      if (this.balloons.length > CONFIG.balloonMax) this.balloons.shift();
    }
    this.start();
  }

  /**
   * A `!balloons` burst: one per equal slot across the width, with staggered
   * starts. Spawned like chat emoji, 100 of them would rise as one solid band.
   */
  burst(glyphs: readonly BalloonGlyph[]) {
    const n = Math.min(glyphs.length, CONFIG.balloonsMaxCount);
    if (!n) return;
    const slot = (STAGE_W - 180) / n;
    for (const [i, glyph] of glyphs.slice(0, n).entries()) {
      this.balloons.push({
        ...this.make(glyph),
        x: 90 + slot * (i + Math.random()),
        delay: Math.floor(Math.random() * CONFIG.balloonsSpreadFrames),
      });
      this.prefetch(glyph);
    }
    const over = this.balloons.length - CONFIG.balloonMax;
    if (over > 0) this.balloons.splice(0, over);
    this.start();
  }

  /**
   * A storm of `count` orbs spread across the whole width: one per equal
   * slot with some jitter, so 15 orbs cover the screen instead of clumping.
   */
  rain(count: number) {
    const n = Math.max(0, Math.min(Math.floor(count), CONFIG.rainMaxCount));
    if (!n) return;
    const slot = (STAGE_W - 120) / n;
    for (let i = 0; i < n; i++) {
      this.drops.push(this.makeDrop(60 + slot * (i + 0.15 + Math.random() * 0.7)));
    }
    const over = this.drops.length - CONFIG.rainOnScreen;
    if (over > 0) this.drops.splice(0, over);
    this.prefetchUrl(DIVINE_URL);
    this.start();
  }

  /**
   * Bind a canvas. StrictMode remounts the layer (mount → unmount → mount);
   * particles stay on this object so the second mount resumes them.
   */
  mount(canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext("2d");
    this.start();
  }

  unmount() {
    this.stop();
    this.ctx = null;
  }

  /** OBS hide/show — a hidden source would otherwise keep the loop alive. */
  setVisible(v: boolean) {
    this.paused = !v;
    if (v) this.start();
    else this.stop();
  }

  destroy() {
    this.unmount();
    this.balloons = [];
    this.drops = [];
    this.images.clear();
  }

  private make(glyph: BalloonGlyph): Balloon {
    const lifeSpan = CONFIG.balloonMaxLife - CONFIG.balloonMinLife;
    return {
      x: 90 + Math.random() * (STAGE_W - 180),
      y: STAGE_H - 70 - Math.random() * 90,
      vx: (Math.random() - 0.5) * 0.7,
      vy: -(2.15 + Math.random() * 1.35),
      delay: 0,
      sway: Math.random() * Math.PI * 2,
      swaySp: 0.035 + Math.random() * 0.05,
      swayAmp: 0.3 + Math.random() * 0.55,
      life: 0,
      max: CONFIG.balloonMinLife + Math.floor(Math.random() * (lifeSpan + 1)),
      size: 46 + Math.random() * 28,
      rot: (Math.random() - 0.5) * 0.5,
      spin: (Math.random() - 0.5) * 0.02,
      glyph,
    };
  }

  private makeDrop(x: number): Drop {
    const size = 54 + Math.random() * 30;
    return {
      x,
      y: -size,
      vy: 3.5 + Math.random() * 2.5,
      delay: Math.floor(Math.random() * CONFIG.rainSpreadFrames),
      sway: Math.random() * Math.PI * 2,
      swaySp: 0.03 + Math.random() * 0.04,
      swayAmp: 0.2 + Math.random() * 0.4,
      life: 0,
      size,
      rot: (Math.random() - 0.5) * 0.6,
      spin: (Math.random() - 0.5) * 0.03,
    };
  }

  private urlFor(glyph: BalloonGlyph): string {
    if (glyph.kind === "emote") {
      return `https://static-cdn.jtvnw.net/emoticons/v2/${glyph.id}/default/dark/2.0`;
    }
    return `https://cdn.jsdelivr.net/gh/twitter/twemoji@14.0.2/assets/72x72/${twemojiName(glyph.text)}.png`;
  }

  private prefetch(glyph: BalloonGlyph) {
    this.prefetchUrl(this.urlFor(glyph));
  }

  private prefetchUrl(url: string) {
    if (this.images.has(url) || typeof Image === "undefined") return;
    this.images.set(url, "loading");
    const img = new Image();
    // no crossOrigin — we never call getImageData; CORS would taint the canvas
    img.onload = () => {
      if (this.images.get(url) === "loading") this.images.set(url, img);
    };
    img.onerror = () => {
      if (this.images.get(url) === "loading") this.images.set(url, "fail");
    };
    img.src = url;
  }

  private start() {
    if (this.raf !== null || this.paused || !this.ctx || !this.busy()) return;
    if (typeof requestAnimationFrame !== "function") return;
    this.raf = requestAnimationFrame(() => this.frame());
  }

  private stop() {
    if (this.raf !== null && typeof cancelAnimationFrame === "function") {
      cancelAnimationFrame(this.raf);
    }
    this.raf = null;
  }

  private busy() {
    return this.balloons.length > 0 || this.drops.length > 0;
  }

  private frame() {
    this.raf = null;
    if (this.paused || !this.ctx) return;
    this.draw();
    if (this.busy() && !this.paused && this.ctx) {
      this.raf = requestAnimationFrame(() => this.frame());
    }
  }

  private draw() {
    const ctx = this.ctx;
    if (!ctx) return;
    ctx.clearRect(0, 0, STAGE_W, STAGE_H);
    this.balloons = this.balloons.filter((b) => b.life < b.max);
    for (const b of this.balloons) {
      if (b.delay > 0) {
        b.delay--;
        continue;
      }
      b.x += b.vx + Math.sin(b.life * b.swaySp + b.sway) * b.swayAmp;
      b.y += b.vy;
      b.rot += b.spin;
      this.paint(ctx, b);
      b.life++;
    }
    this.drops = this.drops.filter((d) => d.y - d.size < STAGE_H);
    for (const d of this.drops) {
      if (d.delay > 0) {
        d.delay--;
        continue;
      }
      d.vy = Math.min(DROP_TERMINAL, d.vy + DROP_GRAVITY);
      d.x += Math.sin(d.life * d.swaySp + d.sway) * d.swayAmp;
      d.y += d.vy;
      d.rot += d.spin;
      this.paintDrop(ctx, d);
      d.life++;
    }
  }

  private paintDrop(ctx: CanvasRenderingContext2D, d: Drop) {
    const slot = this.images.get(DIVINE_URL);
    // still loading: the orb starts above the stage, so skipping a frame or two is invisible
    if (!slot || slot === "loading") return;
    ctx.save();
    ctx.translate(d.x, d.y);
    ctx.rotate(d.rot);
    ctx.shadowColor = "rgba(243,238,228,0.45)";
    ctx.shadowBlur = 16;
    if (slot !== "fail" && slot.complete && slot.naturalWidth > 0) {
      const h = d.size * (slot.naturalHeight / slot.naturalWidth);
      ctx.drawImage(slot, -d.size / 2, -h / 2, d.size, h);
    } else {
      // the image never loaded — a plain glowing orb beats an empty storm
      const r = d.size * 0.32;
      const g = ctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r);
      g.addColorStop(0, "#F3EEE4");
      g.addColorStop(0.6, "#A97BFF");
      g.addColorStop(1, "#3D0F8A");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private paint(ctx: CanvasRenderingContext2D, b: Balloon) {
    const t = b.max > 0 ? b.life / b.max : 1;
    let alpha: number;
    if (t < 0.1) alpha = t / 0.1;
    else if (t < 0.5) alpha = 1;
    else alpha = Math.max(0, 1 - (t - 0.5) / 0.5);

    const scale = t < 0.08 ? t / 0.08 : 1 - 0.1 * ((t - 0.08) / 0.92);
    const url = this.urlFor(b.glyph);
    const slot = this.images.get(url);
    const img = slot && typeof slot !== "string" ? slot : null;
    const ready = img && img.complete && img.naturalWidth > 0;
    const emoji = b.glyph.kind === "emoji" ? b.glyph.text : null;
    if (!ready && !emoji) return;

    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(b.rot);
    ctx.scale(scale, scale);
    ctx.globalAlpha = alpha;
    ctx.shadowColor = "rgba(169,123,255,0.4)";
    ctx.shadowBlur = 18;
    if (ready && img) {
      ctx.drawImage(img, -b.size / 2, -b.size / 2, b.size, b.size);
    } else if (emoji) {
      ctx.fillStyle = "#F3EEE4";
      ctx.font = `${b.size}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji"`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(emoji, 0, 0);
    }
    ctx.restore();
  }
}
