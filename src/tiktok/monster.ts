/**
 * Boba, Rawad's boba-tea plush, and his evil twin, drawn in code after the
 * emotes in D:/Footage/Assets/boba-classes. They are one body: `e` runs from 0,
 * Boba, to 1, Evil Boba, so he can visibly change from one to the other.
 * Everything is in his own coordinates: the origin is the ground under him and
 * he is about 230 tall.
 */
import type { Hunt, Monster } from "./hunt";

type G = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const CREAM = "#f3eee4";
const INK = "#14062e";
const TONGUE = "#ff6f9c";
const TONGUE_DARK = "#c93f70";

const cl = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
/** 0 to 1 as t goes from a to b, eased. */
const step = (t: number, a: number, b: number) => {
  const k = cl((t - a) / (b - a));
  return k * k * (3 - 2 * k);
};

interface Skin {
  /** 0 is Boba, 1 is Evil Boba. */
  e: number;
  body: string;
  shade: string;
  ink: string;
  pearl: string;
  cream: string;
  straw: string;
}

const LOOKS: Record<Exclude<keyof Skin, "e">, [number, number]> = {
  body: [0xf9be7c, 0x7a2ff2],
  shade: [0xe39a52, 0x4c17a8],
  ink: [0x4a1a08, 0x14062e],
  pearl: [0x6e3a26, 0x1f0b47],
  cream: [0xfff4e6, 0xb48cff],
  straw: [0xa5d6a0, 0x6dff7a],
};
const mix = (a: number, b: number, k: number) => `rgb(${[16, 8, 0].map((s) => Math.round(((a >> s) & 255) * (1 - k) + ((b >> s) & 255) * k)).join(",")})`;
function skinOf(e: number, hurt: boolean): Skin {
  const s = { e } as Skin;
  for (const k of Object.keys(LOOKS) as (keyof typeof LOOKS)[]) s[k] = hurt ? "#fff" : mix(LOOKS[k][0], LOOKS[k][1], e);
  return s;
}

function disc(g: G, x: number, y: number, r: number, c: string) {
  g.beginPath();
  g.arc(x, y, r, 0, TAU);
  g.fillStyle = c;
  g.fill();
}
function line(g: G, pts: number[], w: number, c: string) {
  g.strokeStyle = c;
  g.lineWidth = w;
  g.lineCap = "round";
  g.lineJoin = "round";
  g.beginPath();
  g.moveTo(pts[0]!, pts[1]!);
  for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i]!, pts[i + 1]!);
  g.stroke();
}
function curve(g: G, p: [number, number, number, number, number, number], w: number, c: string) {
  g.strokeStyle = c;
  g.lineWidth = w;
  g.lineCap = "round";
  g.beginPath();
  g.moveTo(p[0], p[1]);
  g.quadraticCurveTo(p[2], p[3], p[4], p[5]);
  g.stroke();
}

interface Face {
  /** Where he looks, -1 to 1. */
  lx?: number;
  ly?: number;
  eyes?: "open" | "shut" | "happy" | "crossed" | "wink";
  mouth?: "grin" | "open" | "small";
  /** How far the tongue is out, and which way it swings. */
  tongue?: number;
  swing?: number;
  /** Hands, in his coordinates. */
  l?: [number, number];
  r?: [number, number];
  fingers?: number;
  legs?: number;
}

function oval(g: G, x: number, y: number, rx: number, ry: number, c: string, tilt = 0) {
  g.beginPath();
  g.ellipse(x, y, rx, ry, tilt, 0, TAU);
  g.fillStyle = c;
  g.fill();
}
function arm(g: G, s: Skin, side: 1 | -1, to: [number, number], spread: number) {
  const p: [number, number, number, number, number, number] = [side * 72, -84, (to[0] + side * 116) / 2, (to[1] - 66) / 2, to[0], to[1]];
  curve(g, p, 34, s.ink);
  if (s.e > 0.5) {
    // Claws, for the evil one.
    const up = to[1] < -70 ? 1 : -1;
    for (const a of [-0.6, 0, 0.6]) {
      const q = (-Math.PI / 2) * up + a + spread;
      line(g, [to[0], to[1], to[0] + Math.cos(q) * 27, to[1] + Math.sin(q) * 27], 9, CREAM);
    }
  }
  curve(g, p, 23, s.body);
}

/** Everything but the face. `behind` is the view from the back. */
function cup(g: G, s: Skin, legs: number, behind = false) {
  for (const [x, up] of [[-34, legs], [34, -legs]] as const) {
    const y = -10 - Math.max(0, up) * 16;
    line(g, [x, -26, x, y], 38, s.ink);
    line(g, [x, -26, x, y], 26, s.shade);
  }
  const k = behind ? -1 : 1;
  // The straw and the whipped cream.
  g.save();
  g.translate(k * 42, -196);
  g.rotate(k * 0.24);
  g.fillStyle = s.ink;
  g.fillRect(-17, -40, 34, 62);
  g.fillStyle = s.straw;
  g.fillRect(-11, -34, 22, 56);
  g.fillStyle = "rgba(255,240,150,.75)";
  g.fillRect(-11, -22, 22, 6);
  g.restore();
  const puffs = [[-36, -190, 15], [18, -192, 19], [-10, -199, 23], [2, -220, 14]] as const;
  for (const [x, y, r] of puffs) disc(g, k * x, y, r + 6, s.ink);
  for (const [x, y, r] of puffs) disc(g, k * x, y, r, s.cream);
  curve(g, [-22, -190, -24, -206, -10, -216], 3, s.shade);
  curve(g, [6, -186, 8, -204, 2, -212], 3, s.shade);

  if (s.e > 0) {
    // Horns push out through the rim as he turns.
    for (const d of [-1, 1]) {
      const h: [number, number, number, number, number, number] = [d * 62, -178, d * (62 + 30 * s.e), -186 - 12 * s.e, d * (62 + 22 * s.e), -178 - 50 * s.e];
      curve(g, h, 21 * s.e, s.ink);
      curve(g, h, 11 * s.e, CREAM);
    }
  }
  const body = () => {
    g.beginPath();
    g.moveTo(-72, -164);
    g.bezierCurveTo(-86, -120, -94, -70, -84, -42);
    g.bezierCurveTo(-72, -2, 72, -2, 84, -42);
    g.bezierCurveTo(94, -70, 86, -120, 72, -164);
    g.closePath();
  };
  g.lineJoin = "round";
  body();
  if (s.e > 0) {
    // A cold rim of light, so purple reads on purple.
    g.strokeStyle = `rgba(199,155,255,${0.75 * s.e})`;
    g.lineWidth = 18;
    g.stroke();
  }
  g.strokeStyle = s.ink;
  g.lineWidth = 12;
  g.stroke();
  g.fillStyle = s.body;
  g.fill();
  g.save();
  body();
  g.clip();
  g.strokeStyle = s.shade;
  g.lineWidth = 16;
  g.beginPath();
  g.moveTo(84, -160);
  g.bezierCurveTo(98, -110, 98, -60, 82, -34);
  g.quadraticCurveTo(50, 0, -40, -8);
  g.stroke();
  if (!behind) {
    oval(g, -40, -50, 13, 13, s.pearl);
    oval(g, 40, -50, 13, 13, s.pearl);
    oval(g, 0, -27, 15, 14, s.pearl);
    oval(g, -72, -30, 9, 14, s.pearl, -0.3);
    oval(g, 72, -30, 9, 14, s.pearl, 0.3);
  }
  g.restore();
  // The rim of the cup.
  g.beginPath();
  g.moveTo(-82, -158);
  g.bezierCurveTo(-96, -176, -80, -184, -62, -186);
  g.quadraticCurveTo(0, -196, 62, -186);
  g.bezierCurveTo(80, -184, 96, -176, 82, -158);
  g.bezierCurveTo(76, -150, 68, -152, 60, -154);
  g.quadraticCurveTo(0, -164, -60, -154);
  g.bezierCurveTo(-68, -152, -76, -150, -82, -158);
  g.closePath();
  g.strokeStyle = s.ink;
  g.lineWidth = 11;
  g.stroke();
  g.fillStyle = s.body;
  g.fill();
}

function front(g: G, s: Skin, f: Face, T: number) {
  const evil = s.e > 0.5;
  cup(g, s, f.legs ?? 0);
  if (s.e < 1) {
    g.save();
    g.globalAlpha *= 1 - s.e;
    oval(g, -58, -93, 13, 9, "#ff7d8e");
    oval(g, 58, -93, 13, 9, "#ff7d8e");
    g.restore();
  }

  const eyes = f.eyes ?? "open";
  const blink = eyes === "open" && T % 3.7 < 0.12;
  [-37, 37].forEach((x, i) => {
    const y = -119;
    if (blink || eyes === "shut" || (eyes === "wink" && i === 1)) return curve(g, [x - 18, y, x, y + 15, x + 18, y], 7, s.ink);
    if (eyes === "happy") return curve(g, [x - 18, y + 8, x, y - 20, x + 18, y + 8], 8, s.ink);
    const px = eyes === "crossed" ? (i ? -8 : 8) : (f.lx ?? 0) * 7;
    const py = eyes === "crossed" ? 4 : (f.ly ?? 0) * 7;
    oval(g, x, y, 24, 27, s.ink);
    if (evil) {
      oval(g, x, y, 19, 22, "#ffe08a");
      oval(g, x + px, y + py, 6, 15, INK);
      disc(g, x + px - 7, y - 9, 4, "#fff");
    } else {
      oval(g, x, y, 20, 23, "#5b2a18");
      oval(g, x + 4, y + 12, 11, 7, "#a35c38");
      disc(g, x - 6 + px, y - 9 + py, 8, "#fff");
      disc(g, x - 9 + px, y + 5 + py, 3.5, "#fff");
    }
  });
  if (evil && eyes !== "shut") {
    line(g, [-66, -152, -18, -136], 11, s.ink);
    line(g, [66, -152, 18, -136], 11, s.ink);
  }

  const mouth = f.mouth ?? "grin";
  if (mouth === "small" || (mouth === "grin" && !evil)) curve(g, [-13, -96, 0, mouth === "small" ? -86 : -74, 13, -96], 7, s.ink);
  else {
    const half = evil ? 44 : 24;
    const deep = mouth === "open" ? 44 : 26;
    g.fillStyle = s.ink;
    g.beginPath();
    g.moveTo(-half, -92);
    g.quadraticCurveTo(0, -84, half, -92);
    g.bezierCurveTo(half * 0.9, -92 + deep * 1.25, -half * 0.9, -92 + deep * 1.25, -half, -92);
    g.fill();
    if (evil) {
      g.fillStyle = CREAM;
      for (const x of [-29, -10, 10, 29]) {
        g.beginPath();
        g.moveTo(x - 8, -90);
        g.lineTo(x, -73);
        g.lineTo(x + 8, -90);
        g.fill();
      }
    } else oval(g, 0, -70, 12, 7, TONGUE);
  }
  const out = f.tongue ?? 0;
  if (out > 0.02) {
    const sw = (f.swing ?? 0) * 46 * out;
    const len = 96 * out;
    const y0 = -74;
    curve(g, [0, y0, sw * 0.2, y0 + len * 0.6, sw, y0 + len], 38, TONGUE_DARK);
    curve(g, [0, y0, sw * 0.2, y0 + len * 0.6, sw, y0 + len], 32, TONGUE);
    curve(g, [0, y0 + 6, sw * 0.2, y0 + len * 0.55, sw * 0.8, y0 + len * 0.8], 5, TONGUE_DARK);
  }
  arm(g, s, -1, f.l ?? [-104, -44], f.fingers ?? 0);
  arm(g, s, 1, f.r ?? [104, -44], -(f.fingers ?? 0));
}

function back(g: G, s: Skin, T: number) {
  cup(g, s, Math.sin(T * 8), true);
  // The painted target. He is asking for it.
  for (const [r, c] of [[42, "#fff"], [31, "#a3425a"], [20, "#fff"], [9, "#a3425a"]] as const) disc(g, 0, -82, r, c);
}

export interface Ground {
  /** Bottom edge of the camera, which is the top of the strip. */
  top: number;
  /** Where his feet are. */
  y: number;
  /** Bottom edge of the strip. */
  bottom: number;
  w: number;
}

/** Where an arrow should land, and how high his head is, so a bubble can sit above it. */
export function anchor(m: Monster, d: Ground): { x: number; y: number; head: number } {
  const s = m.boss ? 1.6 : 1;
  const x = cl(m.x, 60, d.w - 60);
  if (m.act === "perch" && m.t > 0.4 && m.t < m.dur - 0.4) return { x, y: d.top - 60, head: d.top - 170 * (m.boss ? 1.1 : 0.8) };
  if (m.act === "lick" && m.t > 0.6) return { x: d.w / 2, y: d.top + 100, head: d.top - 120 };
  if (m.act === "hide" && m.t > 4 && m.t < 4.7) return { x, y: d.y - 150, head: d.y - 325 * s };
  if (m.act === "sign") return { x, y: d.y - 75, head: d.y - 320 * s };
  return { x, y: d.y - 75, head: d.y - 242 * s };
}

export function drawMonster(g: G, h: Hunt, d: Ground, T: number) {
  const m = h.monster;
  if (!m || m.dead > 0.35) return;
  const hurt = m.sinceHit < 0.12;
  const t = m.t;
  const e = m.act === "turn" ? step(t, 1, 2) : m.act === "cured" ? 1 - step(t, 0.5, 1.4) : m.evil ? 1 : 0;
  const skin = skinOf(e, hurt);
  const size = (m.boss ? 1 + 0.6 * (m.act === "turn" ? e : 1) : 1) * (1 + m.dead * 1.5);
  const jolt = m.sinceHit < 0.25 ? Math.sin(m.sinceHit * 90) * 12 : 0;

  g.save();
  g.globalAlpha = 1 - m.dead / 0.35;
  /** Moves to his feet. `sx` and `sy` stretch him. */
  const at = (x: number, y: number, sx = 1, sy = 1, tilt = 0) => {
    g.translate(x + jolt, y);
    g.rotate(tilt);
    g.scale(size * sx, size * sy);
  };
  const shadow = (x: number, k = 1) => {
    g.fillStyle = `rgba(0,0,0,${0.4 * k})`;
    g.beginPath();
    g.ellipse(x, d.y, 100 * size * k, 12, 0, 0, TAU);
    g.fill();
  };
  /** Turning around: he narrows for a moment, like a paper figure. */
  const turn = 0.25 + 0.75 * Math.min(step(t, 0, 0.18), step(m.dur - t, 0, 0.18));

  switch (m.act) {
    case "tongue": {
      const out = step(t, 0.3, 0.6) * step(m.dur - t, 0.1, 0.4);
      const nyah = Math.sin(T * 9);
      shadow(m.x);
      at(m.x, d.y - Math.abs(nyah) * 8, turn * (1 + nyah * 0.03), 1 - nyah * 0.03, nyah * 0.05);
      front(g, skin, { eyes: t % 2.2 > 1.1 ? "crossed" : "wink", mouth: "open", tongue: out * (0.85 + 0.25 * Math.sin(T * 11)), swing: nyah, l: [-100, -150], r: [100, -150], fingers: nyah * 0.5 }, T);
      break;
    }
    case "callout": {
      const out = e * step(t, 1.5, 1.8) * step(m.dur - t, 0.1, 0.4);
      const poke = Math.sin(T * 7) * 6;
      shadow(m.x);
      at(m.x, d.y, turn, 1, 0.04 * Math.sin(T * 5));
      front(g, skin, { eyes: out > 0.5 ? "crossed" : "open", mouth: out > 0.3 ? "open" : "grin", tongue: out, swing: Math.sin(T * 8), l: [-100, -40], r: [70 + poke, -58 + poke], fingers: 0.2, ly: 0.2 }, T);
      break;
    }
    case "lick": {
      // He runs at the camera, squashes his face on the glass and licks it.
      const near = step(t, 0.1, 0.8) * step(m.dur - t, 0.05, 0.6);
      const k = (1 + near * 1.15) / (m.boss ? 1.35 : 1);
      const x = m.x + (d.w / 2 - m.x) * near;
      const press = near > 0.95 ? 1 + 0.04 * Math.sin(T * 7) : 1;
      g.beginPath();
      g.rect(0, 0, d.w, d.bottom);
      g.clip();
      const sweep = Math.sin((t - 1) * 2.6);
      at(x + sweep * 46 * near, d.y + near * 118, k * turn * press, k / press, sweep * 0.07 * near);
      front(g, skin, { mouth: "open", tongue: near * (0.75 + 0.2 * Math.sin(T * 9)), swing: sweep * 1.5, eyes: t % 1.8 > 1.2 ? "crossed" : "open", lx: sweep, l: [-128, -120], r: [128, -120], fingers: 0 }, T);
      break;
    }
    case "hide": {
      g.beginPath();
      g.rect(0, 0, d.w, d.y + 4);
      g.clip();
      const tall = 225 * size;
      const down = t < 0.6 ? step(t, 0.05, 0.5) : t < 4 ? 1 - 0.6 * step(t, 1.5, 1.9) * (1 - step(t, 3.2, 3.5)) : 0;
      const leap = t > 4 ? Math.sin(cl((t - 4) / 0.55) * Math.PI) * 85 : 0;
      const out = t > 4;
      at(m.x, d.y + down * tall - leap, 1, out && t < 4.6 ? 1.12 : 1);
      front(g, skin, out ? { mouth: "open", eyes: t > 5 ? "happy" : "open", l: [-120, -170], r: [120, -170], fingers: Math.sin(T * 8) * 0.3 } : { lx: Math.sin(t * 5), mouth: "small" }, T);
      break;
    }
    case "corner": {
      const right = m.dir > 0;
      if (t < 1.2) {
        shadow(m.x);
        at(m.x, d.y);
        front(g, skin, { lx: m.dir, legs: Math.sin(T * 11) }, T);
      } else {
        const peek = step(t, 1.5, 1.9) * step(m.dur - t, 0, 0.35);
        const edge = right ? d.w : 0;
        at(edge + (right ? 1 : -1) * (130 - peek * 145) * size, d.y, 1, 1, (right ? -1 : 1) * 0.28 * peek);
        const out = step(t, 2.6, 2.9);
        front(g, skin, { lx: right ? -0.8 : 0.8, mouth: out > 0.4 ? "open" : "grin", tongue: out, swing: Math.sin(T * 8), l: [-104, -120], r: [104, -120] }, T);
      }
      break;
    }
    case "wiggle": {
      const w = Math.sin(T * 8);
      shadow(m.x);
      at(m.x + w * 14, d.y, turn, 1 + Math.abs(w) * 0.05, w * 0.09);
      back(g, skin, T);
      break;
    }
    case "perch": {
      // Up on the camera's edge, being rude about the person above.
      const up = step(t, 0.1, 0.5) * step(m.dur - t, 0.05, 0.45);
      const hop = Math.sin(up * Math.PI) * 60;
      const k = (1 - up * 0.2) / (m.boss ? 1.25 : 1);
      const toHim = cl((d.w / 2 - m.x) / 300, -1, 1);
      const out = e * step(t, 2.6, 2.9);
      at(m.x, d.y + (d.top + 14 - d.y) * up - hop, k, k, 0.04 * Math.sin(T * 6));
      front(g, skin, { lx: t > 2.4 ? 0 : toHim, ly: t > 2.4 ? 0 : -0.8, eyes: t > 2.4 ? "wink" : "open", mouth: out > 0.4 ? "open" : "grin", tongue: out, swing: Math.sin(T * 8), l: toHim < 0 ? [-120, -160 + Math.sin(T * 9) * 8] : [-104, -40], r: toHim >= 0 ? [120, -160 + Math.sin(T * 9) * 8] : [104, -40] }, T);
      break;
    }
    case "sign": {
      const up = step(t, 0.2, 0.5) * step(m.dur - t, 0.05, 0.35);
      shadow(m.x);
      const half = 235;
      at(cl(m.x, half * size + 10, d.w - half * size - 10), d.y, turn, 1, 0.03 * Math.sin(T * 5));
      g.save();
      g.translate(0, -262 * up - 30 * (1 - up));
      g.scale(1, Math.max(0.05, up));
      line(g, [0, 0, 0, 90], 12, "#8a5a34");
      g.fillStyle = "#8a5a34";
      g.fillRect(-half, -48, half * 2, 92);
      g.fillStyle = "#d9a86c";
      g.fillRect(-half + 7, -41, half * 2 - 14, 78);
      g.fillStyle = "#24103f";
      g.font = '700 54px "Barlow Condensed",sans-serif';
      g.textAlign = "center";
      g.fillText(m.sign, 0, 16, half * 2 - 40);
      g.restore();
      front(g, skin, { mouth: "grin", eyes: "open", l: [-70, -205 * up - 40 * (1 - up)], r: [70, -205 * up - 40 * (1 - up)], lx: Math.sin(T * 1.7) * 0.6 }, T);
      break;
    }
    case "laugh": {
      const ha = Math.abs(Math.sin(T * 8));
      shadow(m.x);
      at(m.x, d.y - ha * 14, turn, 1 - ha * 0.06, 0.12 * Math.sin(T * 4));
      front(g, skin, { eyes: "happy", mouth: "open", l: [-46, -46], r: [46, -46] }, T);
      break;
    }
    case "dance": {
      const b = Math.sin(T * 5.5);
      shadow(m.x + b * 34);
      at(m.x + b * 34, d.y - Math.abs(Math.cos(T * 5.5)) * 12, turn, 1, b * 0.16);
      front(g, skin, { eyes: b > 0 ? "happy" : "wink", mouth: "grin", l: [-112, b > 0 ? -170 : -40], r: [112, b > 0 ? -40 : -170], legs: b, fingers: b * 0.3 }, T);
      break;
    }
    case "nap": {
      const breath = Math.sin(T * 1.8);
      shadow(m.x, 1.1);
      at(m.x, d.y, 1.14 + breath * 0.03, 0.72 + breath * 0.05);
      front(g, skin, { eyes: "shut", mouth: "small", l: [-60, -30], r: [60, -30] }, T);
      disc(g, 26, -74, 11 + (breath + 1) * 11, "rgba(200,225,255,.55)");
      g.fillStyle = CREAM;
      g.textAlign = "center";
      for (let i = 0; i < 3; i++) {
        const q = (T * 0.4 + i / 3) % 1;
        g.globalAlpha = 1 - q;
        g.font = `700 ${34 + q * 40}px "Barlow Condensed",sans-serif`;
        g.fillText("Z", 70 + q * 80, -160 - q * 110);
      }
      break;
    }
    case "dodge": {
      const hop = Math.sin(cl(t / 0.6) * Math.PI);
      shadow(m.x, 1 - hop * 0.5);
      at(m.x, d.y - hop * 110, turn, 1 + hop * 0.12, hop * 0.3 * m.dir);
      front(g, skin, { eyes: t > 0.6 ? "wink" : "open", mouth: "open", tongue: step(t, 0.5, 0.7), swing: Math.sin(T * 8), l: [-116, -150], r: [116, -150] }, T);
      break;
    }
    case "rest": {
      // Where he spends most of the LIVE: breathing, blinking and looking around.
      const breath = Math.sin(T * 1.7);
      const look = [0, 0, -0.8, 0, 0, 0.8][Math.floor(T / 2.6) % 6]!;
      shadow(m.x);
      at(m.x, d.y, turn * (1 - breath * 0.008), 1 + breath * 0.018);
      front(g, skin, { lx: look, mouth: "grin", l: [-108, -42 - breath * 3], r: [108, -42 - breath * 3] }, T);
      break;
    }
    case "wave": {
      const up = step(t, 0.1, 0.4) * step(m.dur - t, 0, 0.3);
      shadow(m.x);
      at(m.x, d.y, 1, 1, 0.05 * up);
      front(g, skin, { eyes: "happy", mouth: "open", r: [104 + Math.sin(T * 7) * 14 * up, -44 - 116 * up] }, T);
      break;
    }
    case "eat": {
      // One small hop, then he chews.
      const hop = Math.sin(cl(t / 0.45) * Math.PI);
      const chew = t > 0.5 ? Math.sin(T * 10) : 0;
      shadow(m.x, 1 - hop * 0.25);
      at(m.x, d.y - hop * 34, 1 + chew * 0.012, 1 + hop * 0.05 - chew * 0.015);
      front(g, skin, t < 0.4 ? { mouth: "open", l: [-100, -130], r: [100, -130] } : { eyes: "happy", mouth: chew > 0 ? "small" : "grin", l: [-52, -58], r: [52, -58] }, T);
      break;
    }
    case "turn": {
      // He holds his tummy, shakes, and the other one comes out.
      const fear = step(t, 0.2, 1.9) * (t < 1.9 ? 1 : 0);
      const pop = t > 1.9 ? Math.sin(cl((t - 1.9) / 0.5) * Math.PI) : 0;
      shadow(m.x);
      at(m.x + Math.sin(T * 34) * 5 * fear, d.y, 1 - fear * 0.05 + pop * 0.14, 1 + fear * 0.04 + pop * 0.14);
      front(g, skin, t < 1.9 ? { eyes: t < 1 ? "open" : "shut", ly: -1, mouth: "small", l: [-46, -52], r: [46, -52] } : { mouth: "open", l: [-116, -160], r: [116, -160], fingers: Math.sin(T * 6) * 0.2 }, T);
      break;
    }
    case "cured": {
      // The evil drains out of him, then he looks around, confused.
      const daze = 1 - step(t, 1, 1.8);
      shadow(m.x);
      at(m.x, d.y, 1 + Math.sin(T * 7) * 0.05 * daze, 1 - 0.12 * step(t, 0, 0.3) * daze, Math.sin(T * 5) * 0.1 * daze);
      front(g, skin, t < 1.2 ? { eyes: "crossed", mouth: "open", tongue: 0.45 * daze, swing: 0.6 } : { lx: t < 2.6 ? Math.sin(t * 4) : 0, mouth: t < 2.6 ? "small" : "grin", eyes: t > 3.6 ? "happy" : "open" }, T);
      break;
    }
    default: {
      // He waddles.
      const wob = Math.sin(T * 6);
      shadow(m.x);
      at(m.x, d.y - Math.abs(wob) * 4, 1, 1, wob * 0.05);
      front(g, skin, { lx: m.dir, legs: wob, l: [-104, -46 + wob * 6], r: [104, -46 - wob * 6] }, T);
    }
  }
  g.restore();
}
