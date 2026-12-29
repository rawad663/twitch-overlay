/** Rawad's buttons for the hunt. Opens in any browser on the same PC, or as an OBS dock. */
import type { Command, HuntEvent, Wire } from "./events";
import type { Act } from "./taunts";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
let ws: WebSocket | null = null;
const send = (m: Wire) => {
  if (ws && ws.readyState === 1) ws.send(JSON.stringify(m));
};
const command = (c: Command) => send({ t: "command", c });

function connect() {
  ws = new WebSocket(`ws://${location.host}/ws`);
  ws.onopen = () => send({ t: "hello", role: "control" });
  ws.onmessage = (e) => {
    const m = JSON.parse(String(e.data)) as Wire;
    if (m.t === "settings") $<HTMLInputElement>("portal").value = m.settings.portalLine;
    if (m.t !== "status") return;
    const { state, detail, pages } = m.status;
    $("status").className = state;
    $("status").textContent = `TikTok: ${detail}. ${pages === 0 ? "The overlay is not open." : pages === 1 ? "The overlay is open." : `The overlay is open ${pages} times.`}`;
  };
  ws.onclose = () => {
    $("status").className = "error";
    $("status").textContent = "The reader is not running. It should start with Windows; npm run tiktok:start brings it back.";
    setTimeout(connect, 2000);
  };
}

document.querySelectorAll<HTMLButtonElement>("[data-c]").forEach((b) => (b.onclick = () => command(JSON.parse(b.dataset.c!) as Command)));

const button = (into: string, label: string, run: () => void) => {
  const b = document.createElement("button");
  b.type = "button";
  b.textContent = label;
  b.onclick = run;
  $(into).appendChild(b);
};
const ACTS: [Act, string][] = [["tongue", "Tongue out"], ["hide", "Hide"], ["corner", "Peek from the side"], ["wiggle", "Wiggle"], ["perch", "Sit on my camera"], ["sign", "Hold a sign"], ["laugh", "Laugh"], ["dance", "Dance"], ["nap", "Fall asleep"], ["sneak", "Sneak about"], ["scheme", "Plot something"], ["chew", "Eat my camera frame"], ["wave", "Wave"], ["peekaboo", "Peekaboo"], ["hum", "Hum a tune"], ["firefly", "Chase a firefly"]];
for (const [act, label] of ACTS) button("acts", label, () => command({ cmd: "taunt", act }));

const NAMES = ["Sam", "Alex", "Noor", "Mika", "Theo"];
const user = () => NAMES[Math.floor(Math.random() * NAMES.length)]!;
const FAKE: [string, () => HuntEvent][] = [
  ["Joins", () => ({ type: "join", user: user() })],
  ["Comments", () => ({ type: "comment", user: user() })],
  ["Votes 1", () => ({ type: "comment", user: `Voter ${Math.floor(Math.random() * 999)}`, vote: 1 })],
  ["Votes 2", () => ({ type: "comment", user: `Voter ${Math.floor(Math.random() * 999)}`, vote: 2 })],
  ["25 likes", () => ({ type: "like", user: user(), count: 25 })],
  ["Follows", () => ({ type: "follow", user: user() })],
  ["Sends 1 coin", () => ({ type: "gift", user: user(), count: 1, coins: 1 })],
  ["Sends 50 coins", () => ({ type: "gift", user: user(), count: 1, coins: 50 })],
  ["Sends 500 coins", () => ({ type: "gift", user: user(), count: 1, coins: 500 })],
];
for (const [label, make] of FAKE) button("fake", label, () => send({ t: "event", ev: make() }));

let quiet = false;
$("quiet").onclick = () => {
  quiet = !quiet;
  $("quiet").setAttribute("aria-pressed", String(quiet));
  command({ cmd: "quiet", on: quiet });
};
$<HTMLFormElement>("line").onsubmit = (e) => {
  e.preventDefault();
  send({ t: "settings", settings: { portalLine: $<HTMLInputElement>("portal").value.trim() } });
};
connect();
