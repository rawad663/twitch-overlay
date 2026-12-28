/**
 * The page TikTok LIVE Studio shows. Plain canvas and one socket, no framework:
 * LIVE Studio's browser is years behind, and the Next bundle does not run in it.
 *
 *   ?backdrop=1   stand-ins for the camera and game (testing)
 *   ?part=strip   only the strip, for a source that can't be transparent
 *   ?cam= ?strip= ?game= ?bar=   heights in 1080x1920 pixels
 *   ?fps=30       60 by default; 30 leaves more of the PC to the game
 */
import { TIKTOK_STAGE } from "@/design/stage";
import type { Wire } from "./events";
import { Hunt } from "./hunt";
import { Scene } from "./scene";

const params = new URLSearchParams(location.search);
const num = (key: string, fallback: number) => {
  const n = Number(params.get(key));
  return Number.isFinite(n) && n > 0 ? n : fallback;
};
const layout = { cam: num("cam", TIKTOK_STAGE.cam), strip: num("strip", TIKTOK_STAGE.strip), game: num("game", TIKTOK_STAGE.game), bar: num("bar", TIKTOK_STAGE.bar) };
const only = params.get("part") === "strip";

const canvas = document.getElementById("hunt") as HTMLCanvasElement;
canvas.width = TIKTOK_STAGE.w;
canvas.height = only ? layout.strip : TIKTOK_STAGE.h;
const g = canvas.getContext("2d")!;
if (only) g.translate(0, -layout.cam);

const css = getComputedStyle(document.documentElement);
const token = (name: string) => css.getPropertyValue(name).trim();
const hunt = new Hunt();
const scene = new Scene(
  g,
  { violet: token("--violet"), deep: token("--deep"), rune: token("--rune"), cream: token("--cream"), gain: token("--ember") },
  layout,
  params.get("backdrop") === "1",
);

function fit() {
  const s = Math.min(innerWidth / canvas.width, innerHeight / canvas.height);
  canvas.style.width = `${canvas.width * s}px`;
  canvas.style.height = `${canvas.height * s}px`;
}
addEventListener("resize", fit);
fit();

let socket: WebSocket | null = null;
let restored = false;
function connect() {
  const ws = new WebSocket(`ws://${location.host}/ws`);
  socket = ws;
  ws.onopen = () => ws.send(JSON.stringify({ t: "hello", role: "hunt" } satisfies Wire));
  ws.onmessage = (e) => {
    const m = JSON.parse(String(e.data)) as Wire;
    if (m.t === "event") hunt.event(m.ev);
    else if (m.t === "command") hunt.command(m.c);
    else if (m.t === "settings") hunt.settings = m.settings;
    else if (m.t === "snapshot" && !restored) hunt.restore(m.snapshot);
    if (m.t === "snapshot") restored = true;
  };
  ws.onclose = () => setTimeout(connect, 2000);
  ws.onerror = () => ws.close();
}
connect();
setInterval(() => {
  if (socket && socket.readyState === 1) socket.send(JSON.stringify({ t: "snapshot", snapshot: hunt.snapshot() } satisfies Wire));
}, 5000);

const gap = 1000 / num("fps", 60);
let last = performance.now();
function frame(now: number) {
  requestAnimationFrame(frame);
  const passed = now - last;
  if (passed < gap - 2) return;
  last = now;
  const dt = Math.min(0.1, passed / 1000);
  hunt.tick(dt);
  scene.draw(hunt, dt);
}
// Canvas text does not wait for fonts by itself.
const fonts = document.fonts;
const ready = fonts ? Promise.all([fonts.load('700 40px "Rajdhani"'), fonts.load('700 40px "Barlow Condensed"')]) : Promise.resolve();
ready.catch(() => undefined).then(() => requestAnimationFrame(frame));

declare global {
  interface Window {
    hunt: Hunt;
  }
}
/** For the browser console and scripts/verify-hunt.mjs. */
window.hunt = hunt;
