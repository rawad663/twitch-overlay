/** TikTok's chat and numbers for Rawad, as an OBS dock. Viewer text is only ever set as text, never as HTML. */
import type { FeedItem, Stats, Wire } from "./events";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const list = $("list");
const SAYS: Record<FeedItem["kind"], string> = { comment: "", join: "joined", follow: "followed you", share: "shared the LIVE", gift: "sent" };
const MAX = 150;

/** Everything under the line arrived in the last five minutes. It moves down by itself as messages age. */
const RECENT = 5 * 60_000;
const line = document.createElement("li");
line.id = "recent";
line.textContent = "Last 5 minutes";
function placeLine() {
  const joins = $<HTMLInputElement>("joins").checked;
  const since = Date.now() - RECENT;
  const items = Array.from(list.children).filter((li) => li !== line && (joins || li.className !== "join")) as HTMLElement[];
  const first = items.findIndex((li) => Number(li.dataset.at) > since);
  // With nothing older above it, or nothing recent below it, there is nothing to separate.
  if (first < 1) line.remove();
  else if (line.nextElementSibling !== items[first]) list.insertBefore(line, items[first]!);
}

const atBottom = () => list.scrollHeight - list.scrollTop - list.clientHeight < 60;
const toBottom = () => {
  list.scrollTop = list.scrollHeight;
  $("down").hidden = true;
};

function add(items: FeedItem[]) {
  // Reading back up the chat should not be yanked down by the next message.
  const stay = !atBottom();
  for (const item of items) {
    const li = document.createElement("li");
    li.className = item.kind;
    li.dataset.at = String(item.at);
    li.title = new Date(item.at).toLocaleTimeString();
    const who = document.createElement("b");
    who.textContent = item.user;
    li.append(who, [SAYS[item.kind], item.text ?? ""].filter(Boolean).join(" "));
    list.append(li);
  }
  line.remove();
  while (list.children.length > MAX) list.firstElementChild!.remove();
  placeLine();
  if (!stay) toBottom();
  else if (items.some((i) => i.kind !== "join")) $("down").hidden = false;
}

const show = (n: number | null) => (n === null ? "–" : n.toLocaleString("en-US"));
function numbers(s: Stats) {
  for (const k of ["watching", "likes", "followers", "newFollows", "comments"] as const) $(k).textContent = show(s[k]);
  $("gifts").textContent = s.coins ? `${show(s.gifts)} (${show(s.coins)} coins)` : show(s.gifts);
}

let names: string[] = [];
let watching: number | null = null;
function viewers() {
  const stay = !atBottom();
  const chips = names.map((name) => {
    const li = document.createElement("li");
    li.textContent = li.title = name;
    return li;
  });
  const unnamed = (watching ?? 0) - names.length;
  if (names.length && unnamed > 0) {
    const li = document.createElement("li");
    li.className = "more";
    li.textContent = `+${show(unnamed)} more`;
    li.title = "TikTok has not sent their names";
    chips.push(li);
  }
  $("names").textContent = "";
  $("names").append(...chips);
  // Another row of names makes the chat shorter; keep its last line in sight.
  if (!stay) toBottom();
}

function connect() {
  const ws = new WebSocket(`ws://${location.host}/ws`);
  ws.onopen = () => {
    list.textContent = "";
    ws.send(JSON.stringify({ t: "hello", role: "feed" } satisfies Wire));
  };
  ws.onmessage = (e) => {
    const m = JSON.parse(String(e.data)) as Wire;
    if (m.t === "feed") add(m.items);
    else if (m.t === "clear") list.textContent = "";
    else if (m.t === "stats") {
      numbers(m.stats);
      if (watching !== m.stats.watching) {
        watching = m.stats.watching;
        viewers();
      }
    } else if (m.t === "viewers") {
      names = m.names;
      viewers();
    }
    else if (m.t === "status") {
      $("status").className = m.status.state;
      $("status").textContent = `TikTok: ${m.status.detail}`;
    }
  };
  ws.onclose = () => {
    names = [];
    viewers();
    $("status").className = "error";
    $("status").textContent = "The reader is not running. It should start with Windows; npm run tiktok:start brings it back.";
    setTimeout(connect, 2000);
  };
}
list.onscroll = () => {
  if (atBottom()) $("down").hidden = true;
};
$("down").onclick = toBottom;
$<HTMLInputElement>("joins").onchange = (e) => {
  list.classList.toggle("nojoins", !(e.target as HTMLInputElement).checked);
  placeLine();
  toBottom();
};
setInterval(() => {
  const stay = !atBottom();
  placeLine();
  if (!stay) toBottom();
}, 5000);
connect();
