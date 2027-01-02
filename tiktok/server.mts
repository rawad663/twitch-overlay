/**
 * The hunt's local side: reads the LIVE, serves the overlay page and passes
 * events to it. It listens on this computer only.
 *
 *   npm run tiktok:start   installs it as a Windows task that starts hidden at sign-in
 *   npm run tiktok:stop    stops it and removes the task
 *   npm run tiktok         reads the LIVE in this window
 *   npm run tiktok:demo    a made-up audience instead, on the next port up
 *
 * Settings go in tiktok/.env (git-ignored): TIKTOK_USERNAME, PORT, and
 * EULER_API_KEY if the shared connection limit is ever hit.
 */
import { createServer, type IncomingMessage } from "node:http";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { WebSocketServer, type WebSocket } from "ws";
import { DEFAULT_SETTINGS, type FeedItem, type HuntEvent, type ReaderStatus, type Settings, type Snapshot, type Stats, type Wire } from "../src/tiktok/events";
import type { FeedUser } from "../src/tiktok/feed";
import { makeViewers } from "../src/tiktok/viewers";
import { startDemo } from "./demo";
import { makeNamer, startReader } from "./reader";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..");
const data = resolve(here, "data");
mkdirSync(data, { recursive: true });
try {
  process.loadEnvFile(resolve(here, ".env"));
} catch {}

const demo = process.argv.includes("--demo");
const port = Number(process.env.PORT) || (demo ? 4664 : 4663);
const username = (process.env.TIKTOK_USERNAME ?? "rawad663").trim().replace(/^@/, "");
/** LIVE Studio is reported to refuse "localhost" links. This public name simply points back to this computer. */
const ALIAS = "hunt.localtest.me";
const HOSTS = new Set(["localhost", "127.0.0.1", "[::1]", ALIAS]);

const read = <T,>(file: string, fallback: T): T => {
  try {
    return JSON.parse(readFileSync(resolve(data, file), "utf8")) as T;
  } catch {
    return fallback;
  }
};
const save = (file: string, value: unknown) => {
  try {
    writeFileSync(resolve(data, file), JSON.stringify(value));
  } catch (error) {
    console.error(`could not save ${file}:`, error);
  }
};

/* ── the page, built for an old browser ── */

const bundle = async (entry: string) => {
  const out = await build({ entryPoints: [resolve(root, "src/tiktok", entry)], bundle: true, write: false, format: "iife", target: "chrome69", tsconfig: resolve(root, "tsconfig.json"), logLevel: "warning" });
  return out.outputFiles[0]!.text;
};
const tokens = readFileSync(resolve(root, "src/design/tokens.css"), "utf8");
const font = (pkg: string, weight: number) => readFileSync(resolve(root, `node_modules/@fontsource/${pkg}/files/${pkg}-latin-${weight}-normal.woff2`));
const files = new Map<string, { type: string; body: string | Buffer }>();
const FACES = [["Rajdhani", "rajdhani", 500], ["Rajdhani", "rajdhani", 700], ["Barlow Condensed", "barlow-condensed", 700]] as const;
const faces = FACES.map(([family, pkg, weight]) => {
  files.set(`/${pkg}-${weight}.woff2`, { type: "font/woff2", body: font(pkg, weight) });
  return `@font-face{font-family:"${family}";font-weight:${weight};src:url(/${pkg}-${weight}.woff2) format("woff2")}`;
}).join("");
const html = (title: string, css: string, body: string, js: string) =>
  `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${title}</title><meta name="viewport" content="width=device-width,initial-scale=1"><style>${tokens}${faces}${css}</style></head><body>${body}<script src="${js}"></script></body></html>`;
files.set("/", { type: "text/html; charset=utf-8", body: html("The hunt", "body{overflow:hidden}canvas{display:block}", '<canvas id="hunt"></canvas>', "/main.js") });
files.set("/control", { type: "text/html; charset=utf-8", body: html("Hunt control", readFileSync(resolve(here, "control.css"), "utf8"), readFileSync(resolve(here, "control.html"), "utf8"), "/control.js") });
files.set("/feed", { type: "text/html; charset=utf-8", body: html("TikTok feed", readFileSync(resolve(here, "feed.css"), "utf8"), readFileSync(resolve(here, "feed.html"), "utf8"), "/feed.js") });
files.set("/feed.js", { type: "text/javascript; charset=utf-8", body: await bundle("feed-panel.ts") });
files.set("/main.js", { type: "text/javascript; charset=utf-8", body: await bundle("main.ts") });
files.set("/control.js", { type: "text/javascript; charset=utf-8", body: await bundle("control.ts") });

const hostOf = (value: string | undefined) => {
  try {
    return new URL(value && !value.includes("//") ? `http://${value}` : (value ?? "")).hostname;
  } catch {
    return "";
  }
};

const http = createServer((req, res) => {
  // Checking the name stops a web page from reaching this server through a name of its own.
  const file = HOSTS.has(hostOf(req.headers.host)) ? files.get((req.url ?? "/").split("?")[0]!) : undefined;
  if (!file) {
    res.writeHead(404).end();
    return;
  }
  res.writeHead(200, { "content-type": file.type, "cache-control": "no-store" }).end(file.body);
});

/* ── passing events on ── */

type Role = "hunt" | "control" | "feed";
const roles = new Map<WebSocket, Role | null>();
const status: ReaderStatus = { state: "off", detail: "", pages: 0 };
let settings: Settings = { ...DEFAULT_SETTINGS, ...read<Partial<Settings>>("settings.json", {}) };
let followers: number | null = null;
/** Belongs to one LIVE: a different room id wipes it (see onLive). */
const old = read<{ room: string; snapshot: Snapshot | null }>("snapshot.json", { room: "", snapshot: null });
let room = demo ? "demo" : old.room;
let snapshot: Snapshot | null = demo ? null : old.snapshot;
let pageOpened: () => void = () => undefined;

const send = (ws: WebSocket, m: Wire) => {
  if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(m));
};
const all = (role: Role, m: Wire) => {
  for (const [ws, r] of roles) if (r === role) send(ws, m);
};
const publish = () => {
  status.pages = [...roles.values()].filter((r) => r === "hunt").length;
  all("control", { t: "status", status });
  all("feed", { t: "status", status });
};
const emit = (ev: HuntEvent) => {
  if (ev.type === "followers") followers = ev.count;
  if (ev.type === "follow" && followers !== null) followers++;
  // The total is for the feed panel only: the overlay leaves it to TikTok's own follower goal.
  if (ev.type !== "followers") all("hunt", { t: "event", ev });
  if (ev.type === "followers" || ev.type === "follow") change({ followers });
};

/* ── Rawad's feed panel: kept in memory only, never written to disk ── */

const KEEP = 150;
let recent: FeedItem[] = [];
const stats: Stats = { watching: null, likes: null, followers: null, newFollows: 0, comments: 0, gifts: 0, coins: 0 };
const change = (c: Partial<Stats>) => {
  Object.assign(stats, c);
  all("feed", { t: "stats", stats });
  tellViewers();
};
const viewers = makeViewers(username);
let told = "[]";
const watchers = () => (status.state === "live" || status.state === "demo" ? viewers.names(Date.now(), stats.watching) : []);
function tellViewers() {
  const names = watchers();
  if (JSON.stringify(names) === told) return;
  told = JSON.stringify(names);
  all("feed", { t: "viewers", names });
}
const saw = (users: (FeedUser | undefined)[]) => {
  viewers.saw(users, Date.now());
  tellViewers();
};
const feed = (item: Omit<FeedItem, "at">, coins = 0) => {
  const line: FeedItem = { ...item, at: Date.now() };
  recent = [...recent, line].slice(-KEEP);
  all("feed", { t: "feed", items: [line] });
  if (item.kind === "comment") change({ comments: stats.comments + 1 });
  if (item.kind === "follow") change({ newFollows: stats.newFollows + 1 });
  if (item.kind === "gift") change({ gifts: stats.gifts + 1, coins: stats.coins + coins });
};

const sockets = new WebSocketServer({
  server: http,
  path: "/ws",
  verifyClient: ({ origin, req }: { origin?: string; req: IncomingMessage }) => HOSTS.has(hostOf(req.headers.host)) && (!origin || HOSTS.has(hostOf(origin))),
});
sockets.on("connection", (ws) => {
  roles.set(ws, null);
  ws.on("message", (raw) => {
    let m: Wire;
    try {
      m = JSON.parse(String(raw)) as Wire;
    } catch {
      return;
    }
    const role = roles.get(ws);
    if (m.t === "hello") {
      roles.set(ws, m.role);
      pageOpened();
      send(ws, { t: "settings", settings });
      if (m.role === "hunt") {
        if (snapshot) send(ws, { t: "snapshot", snapshot });
      }
      if (m.role === "feed") {
        send(ws, { t: "stats", stats });
        send(ws, { t: "viewers", names: watchers() });
        send(ws, { t: "feed", items: recent });
      }
      publish();
    } else if (m.t === "snapshot" && role === "hunt") {
      snapshot = m.snapshot;
      if (!demo) save("snapshot.json", { room, snapshot });
    } else if (role === "control" && m.t === "command") all("hunt", m);
    else if (role === "control" && m.t === "event") all("hunt", m);
    else if (role === "control" && m.t === "settings") {
      settings = { portalLine: String(m.settings.portalLine).slice(0, 60) || DEFAULT_SETTINGS.portalLine };
      save("settings.json", settings);
      all("hunt", { t: "settings", settings });
    }
  });
  ws.on("close", () => {
    roles.delete(ws);
    publish();
  });
  ws.on("error", () => ws.close());
});

let logged = "";
const setStatus = (state: ReaderStatus["state"], detail: string) => {
  // Off the air it tries every 45 seconds: say so once, not all day.
  if (state !== "connecting" && logged !== detail) console.log(`${new Date().toLocaleString()} [tiktok] ${state}: ${detail}`);
  if (state !== "connecting") logged = detail;
  status.state = state;
  status.detail = detail;
  publish();
  tellViewers();
};

http.on("error", (error: NodeJS.ErrnoException) => {
  console.error(error.code === "EADDRINUSE" ? `Port ${port} is taken: the hunt is probably already running.` : error.message);
  process.exit(1);
});
/** A different LIVE: the panel and the hunt start from nothing. */
const onLive = (id: string) => {
  if (id === room) return;
  room = id;
  snapshot = null;
  recent = [];
  viewers.clear();
  Object.assign(stats, { watching: null, likes: null, newFollows: 0, comments: 0, gifts: 0, coins: 0 });
  all("hunt", { t: "command", c: { cmd: "newlive" } });
  all("feed", { t: "clear" });
  change({});
};

http.listen(port, "127.0.0.1", () => {
  if (!demo) writeFileSync(resolve(data, "reader.pid"), String(process.pid));
  console.log(`\nOverlay for LIVE Studio:  http://${ALIAS}:${port}/`);
  console.log(`Control page:             http://localhost:${port}/control`);
  console.log(`Comments and numbers:     http://localhost:${port}/feed`);
  console.log(`Test it in a browser:     http://localhost:${port}/?backdrop=1\n`);
  if (demo) {
    setStatus("demo", "a made-up audience");
    startDemo(emit, feed, change, saw);
    return;
  }
  let blocked: string[] = [];
  try {
    blocked = readFileSync(resolve(data, "blocked-names.txt"), "utf8").split(/\r?\n/);
  } catch {}
  pageOpened = startReader({ username, signKey: process.env.EULER_API_KEY?.trim() || undefined, name: makeNamer(blocked), emit, feed, saw, stats: change, status: setStatus, onLive, wanted: () => [...roles.values()].some((r) => r !== null) });
});
