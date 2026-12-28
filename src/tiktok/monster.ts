/**
 * Gloomhorn, drawn in code. He has three views: from the side while he paces,
 * from the front when he looks at the viewer, and from behind when he is being
 * rude. Everything is in his own coordinates: the origin is the ground under
 * him and he is about 205 tall.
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
  body: string;
  dark: string;
  belly: string;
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

function side(g: G, s: Skin, wob: number, open: number, berserk: boolean) {
  curve(g, [-75, -55, -140, -60, -135, -115 + wob * 12], 22, s.dark);
  g.fillStyle = CREAM;
  g.beginPath();
  g.moveTo(-150, -108 + wob * 12);
  g.lineTo(-130, -150 + wob * 12);
  g.lineTo(-114, -104 + wob * 12);
  g.fill();
  for (const [x, k] of [[-48, 1], [-8, -1], [34, 1], [66, -1]] as const) line(g, [x, -45, x + wob * k * 16, -10 - Math.max(0, wob * k) * 14], 26, k > 0 ? s.body : s.dark);
  g.fillStyle = s.body;
  g.beginPath();
  g.moveTo(-95, -55);
  g.bezierCurveTo(-100, -135, -30, -150, 25, -150);
  g.bezierCurveTo(100, -155, 118, -95, 106, -62);
  g.bezierCurveTo(90, -18, -80, -12, -95, -55);
  g.fill();
  g.fillStyle = s.dark;
  g.beginPath();
  g.moveTo(-95, -55);
  g.bezierCurveTo(-40, -30, 60, -32, 106, -62);
  g.bezierCurveTo(90, -18, -80, -12, -95, -55);
  g.fill();
  for (let i = 0; i < 4; i++) {
    g.beginPath();
    g.moveTo(-82 + i * 25, -112 - i * 9);
    g.lineTo(-78 + i * 25, -150 - i * 8);
    g.lineTo(-54 + i * 25, -124 - i * 7);
    g.fill();
  }
  curve(g, [30, -145, 18, -205, 62, -206], 15, CREAM);
  curve(g, [72, -140, 96, -198, 132, -184], 15, CREAM);
  const r = berserk ? 21 : 17;
  for (const [x, y] of [[42, -102], [86, -100]] as const) {
    disc(g, x, y, r, berserk ? "#ffe2ad" : "#fff");
    disc(g, x + 5, y + 2, 8, INK);
  }
  line(g, [24, -126, 54, -114], 8, INK);
  line(g, [104, -122, 78, -114], 8, INK);
  g.fillStyle = INK;
  g.beginPath();
  g.moveTo(26, -72);
  g.quadraticCurveTo(66, -60, 104, -74);
  g.quadraticCurveTo(66, -48 + 8 + open * 24, 26, -72);
  g.fill();
  g.fillStyle = CREAM;
  for (const x of [38, 58, 78]) {
    g.beginPath();
    g.moveTo(x, -70);
    g.lineTo(x + 7, -52);
    g.lineTo(x + 14, -70);
    g.fill();
  }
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
  brow?: number;
}

function hand(g: G, x: number, y: number, up: number, spread: number, c: string) {
  disc(g, x, y, 17, c);
  for (const a of [-0.7, 0, 0.7]) {
    const q = -Math.PI / 2 * up + a + spread;
    line(g, [x, y, x + Math.cos(q) * 30, y + Math.sin(q) * 30], 11, c);
    disc(g, x + Math.cos(q) * 33, y + Math.sin(q) * 33, 5, CREAM);
  }
}

function frontBody(g: G, s: Skin, legs: number) {
  line(g, [-42, -30, -44, -12 - Math.max(0, legs) * 18], 34, s.dark);
  line(g, [42, -30, 44, -12 - Math.max(0, -legs) * 18], 34, s.dark);
  curve(g, [-46, -150, -78, -190, -44, -214], 18, CREAM);
  curve(g, [46, -150, 78, -190, 44, -214], 18, CREAM);
  g.fillStyle = s.body;
  g.beginPath();
  g.moveTo(-98, -78);
  g.bezierCurveTo(-104, -150, -60, -172, 0, -172);
  g.bezierCurveTo(60, -172, 104, -150, 98, -78);
  g.bezierCurveTo(92, -8, -92, -8, -98, -78);
  g.fill();
}

function front(g: G, s: Skin, f: Face, T: number, berserk = false) {
  frontBody(g, s, f.legs ?? 0);
  g.fillStyle = s.belly;
  g.beginPath();
  g.ellipse(0, -42, 58, 24, 0, 0, TAU);
  g.fill();

  const eyes = f.eyes ?? "open";
  const blink = eyes === "open" && T % 3.7 < 0.12;
  [-36, 36].forEach((x, i) => {
    const shut = blink || eyes === "shut" || (eyes === "wink" && i === 1);
    if (shut) curve(g, [x - 22, -116, x, -100, x + 22, -116], 8, INK);
    else if (eyes === "happy") curve(g, [x - 22, -106, x, -134, x + 22, -106], 9, INK);
    else {
      disc(g, x, -116, 27, berserk ? "#ffe2ad" : "#fff");
      const px = eyes === "crossed" ? (i ? -11 : 11) : (f.lx ?? 0) * 12;
      const py = eyes === "crossed" ? 6 : (f.ly ?? 0) * 11;
      disc(g, x + px, -116 + py, 12, INK);
      disc(g, x + px - 4, -120 + py, 4, "#fff");
    }
  });
  if (eyes !== "shut") {
    const b = f.brow ?? 1;
    line(g, [-64, -150 - b * 2, -18, -150 + b * 9], 10, INK);
    line(g, [64, -150 - b * 2, 18, -150 + b * 9], 10, INK);
  }

  const mouth = f.mouth ?? "grin";
  const depth = mouth === "open" ? 46 : mouth === "small" ? 8 : 24;
  const half = mouth === "small" ? 18 : 50;
  g.fillStyle = INK;
  g.beginPath();
  g.moveTo(-half, -82);
  g.quadraticCurveTo(0, -72, half, -82);
  g.quadraticCurveTo(half * 0.7, -82 + depth * 1.5, 0, -80 + depth * 1.5);
  g.quadraticCurveTo(-half * 0.7, -82 + depth * 1.5, -half, -82);
  g.fill();
  if (mouth !== "small") {
    g.fillStyle = CREAM;
    for (const x of [-36, -12, 12, 36]) {
      g.beginPath();
      g.moveTo(x - 9, -78);
      g.lineTo(x, -78 + 17);
      g.lineTo(x + 9, -78);
      g.fill();
    }
  }
  const out = f.tongue ?? 0;
  if (out > 0.02) {
    const sw = (f.swing ?? 0) * 46 * out;
    const len = 96 * out;
    const y0 = -66;
    curve(g, [0, y0, sw * 0.2, y0 + len * 0.6, sw, y0 + len], 40, TONGUE_DARK);
    curve(g, [0, y0, sw * 0.2, y0 + len * 0.6, sw, y0 + len], 34, TONGUE);
    curve(g, [0, y0 + 6, sw * 0.2, y0 + len * 0.55, sw * 0.8, y0 + len * 0.8], 5, TONGUE_DARK);
  }
  const l = f.l ?? [-112, -40];
  const r = f.r ?? [112, -40];
  curve(g, [-88, -88, (l[0] - 130) / 2, (l[1] - 60) / 2, l[0], l[1]], 24, s.body);
  curve(g, [88, -88, (r[0] + 130) / 2, (r[1] - 60) / 2, r[0], r[1]], 24, s.body);
  const w = f.fingers ?? 0;
  hand(g, l[0], l[1], l[1] < -70 ? 1 : -1, w, s.body);
  hand(g, r[0], r[1], r[1] < -70 ? 1 : -1, -w, s.body);
}

function back(g: G, s: Skin, T: number) {
  frontBody(g, s, Math.sin(T * 8));
  // The painted target. He is asking for it.
  [[46, "#fff"], [34, "#a3425a"], [22, "#fff"], [10, "#a3425a"]].forEach(([r, c]) => disc(g, 0, -70, r as number, c as string));
  const w = Math.sin(T * 8);
  curve(g, [0, -112, 50 * w, -170, 80 * w, -196], 20, s.dark);
  g.fillStyle = CREAM;
  g.beginPath();
  g.moveTo(80 * w - 16, -192);
  g.lineTo(80 * w + w * 14, -232);
  g.lineTo(80 * w + 16, -192);
  g.fill();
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
  if (m.act === "hide" && m.t > 4 && m.t < 4.7) return { x, y: d.y - 150, head: d.y - 345 * s };
  if (m.act === "sign") return { x, y: d.y - 75, head: d.y - 320 * s };
  return { x, y: d.y - 75, head: d.y - 222 * s };
}

export function drawMonster(g: G, h: Hunt, d: Ground, T: number) {
  const m = h.monster;
  if (!m || m.dead > 0.35) return;
  const berserk = h.full > 0;
  const hurt = m.sinceHit < 0.12;
  const skin: Skin = hurt ? { body: "#fff", dark: "#fff", belly: "#fff" } : { body: berserk ? "#8a35ff" : m.boss ? "#5519b8" : "#6427cf", dark: "#3d0f8a", belly: "#7d47de" };
  const size = (m.boss ? 1.6 : 1) * (1 + m.dead * 1.5);
  const t = m.t;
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
      front(g, skin, { eyes: t % 2.2 > 1.1 ? "crossed" : "wink", mouth: "open", tongue: out * (0.85 + 0.25 * Math.sin(T * 11)), swing: nyah, l: [-100, -150], r: [100, -150], fingers: nyah * 0.5 }, T, berserk);
      break;
    }
    case "callout": {
      const out = step(t, 1.5, 1.8) * step(m.dur - t, 0.1, 0.4);
      const poke = Math.sin(T * 7) * 6;
      shadow(m.x);
      at(m.x, d.y, turn, 1, 0.04 * Math.sin(T * 5));
      front(g, skin, { eyes: out > 0.5 ? "crossed" : "open", mouth: out > 0.3 ? "open" : "grin", tongue: out, swing: Math.sin(T * 8), l: [-100, -40], r: [70 + poke, -58 + poke], fingers: 0.2, ly: 0.2 }, T, berserk);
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
      front(g, skin, { mouth: "open", tongue: near * (0.75 + 0.2 * Math.sin(T * 9)), swing: sweep * 1.5, eyes: t % 1.8 > 1.2 ? "crossed" : "open", lx: sweep, l: [-128, -120], r: [128, -120], fingers: 0 }, T, berserk);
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
      front(g, skin, out ? { mouth: "open", eyes: t > 5 ? "happy" : "open", l: [-120, -170], r: [120, -170], fingers: Math.sin(T * 8) * 0.3 } : { lx: Math.sin(t * 5), mouth: "small" }, T, berserk);
      break;
    }
    case "corner": {
      const right = m.dir > 0;
      if (t < 1.2) {
        shadow(m.x);
        at(m.x, d.y, m.dir);
        side(g, skin, Math.sin(T * 11), 0, berserk);
      } else {
        const peek = step(t, 1.5, 1.9) * step(m.dur - t, 0, 0.35);
        const edge = right ? d.w : 0;
        at(edge + (right ? 1 : -1) * (130 - peek * 145) * size, d.y, 1, 1, (right ? -1 : 1) * 0.28 * peek);
        const out = step(t, 2.6, 2.9);
        front(g, skin, { lx: right ? -0.8 : 0.8, mouth: out > 0.4 ? "open" : "grin", tongue: out, swing: Math.sin(T * 8), l: [-104, -120], r: [104, -120] }, T, berserk);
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
      const out = step(t, 2.6, 2.9);
      at(m.x, d.y + (d.top + 14 - d.y) * up - hop, k, k, 0.04 * Math.sin(T * 6));
      front(g, skin, { lx: t > 2.4 ? 0 : toHim, ly: t > 2.4 ? 0 : -0.8, eyes: t > 2.4 ? "wink" : "open", mouth: out > 0.4 ? "open" : "grin", tongue: out, swing: Math.sin(T * 8), l: toHim < 0 ? [-120, -160 + Math.sin(T * 9) * 8] : [-104, -40], r: toHim >= 0 ? [120, -160 + Math.sin(T * 9) * 8] : [104, -40] }, T, berserk);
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
      front(g, skin, { mouth: "grin", eyes: "open", l: [-70, -205 * up - 40 * (1 - up)], r: [70, -205 * up - 40 * (1 - up)], lx: Math.sin(T * 1.7) * 0.6 }, T, berserk);
      break;
    }
    case "laugh": {
      const ha = Math.abs(Math.sin(T * 8));
      shadow(m.x);
      at(m.x, d.y - ha * 14, turn, 1 - ha * 0.06, 0.12 * Math.sin(T * 4));
      front(g, skin, { eyes: "happy", mouth: "open", l: [-46, -46], r: [46, -46] }, T, berserk);
      break;
    }
    case "dance": {
      const b = Math.sin(T * 5.5);
      shadow(m.x + b * 34);
      at(m.x + b * 34, d.y - Math.abs(Math.cos(T * 5.5)) * 12, turn, 1, b * 0.16);
      front(g, skin, { eyes: b > 0 ? "happy" : "wink", mouth: "grin", l: [-112, b > 0 ? -170 : -40], r: [112, b > 0 ? -40 : -170], legs: b, fingers: b * 0.3 }, T, berserk);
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
      front(g, skin, { eyes: t > 0.6 ? "wink" : "open", mouth: "open", tongue: step(t, 0.5, 0.7), swing: Math.sin(T * 8), l: [-116, -150], r: [116, -150] }, T, berserk);
      break;
    }
    case "rest": {
      // Where he spends most of the LIVE: breathing, blinking and looking around.
      const breath = Math.sin(T * 1.7);
      const look = [0, 0, -0.8, 0, 0, 0.8][Math.floor(T / 2.6) % 6]!;
      shadow(m.x);
      at(m.x, d.y, turn * (1 - breath * 0.008), 1 + breath * 0.018);
      front(g, skin, { lx: look, mouth: "grin", l: [-108, -42 - breath * 3], r: [108, -42 - breath * 3] }, T, berserk);
      break;
    }
    default: {
      const wob = Math.sin(T * (berserk ? 11 : 6));
      const pounce = berserk ? Math.abs(Math.sin(T * 3.5)) * 26 : 0;
      shadow(m.x, 1 - pounce / 140);
      at(m.x, d.y - pounce, m.dir, 1 + wob * 0.025);
      side(g, skin, wob, berserk ? 1 : 0, berserk);
    }
  }
  g.restore();
}
