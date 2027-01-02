/** A made-up audience, about ten times busier than a real evening so there is something to look at. */
import type { FeedItem, HuntEvent, Stats } from "../src/tiktok/events";
import type { FeedUser } from "../src/tiktok/feed";

const NAMES = ["Sam", "Alex", "Mika", "Jules", "Noor", "Theo", "Kit", "Remy", "Dani", "Ozzy", "Priya", "Luca"];

const SAID = ["what build is this?", "monk or witch?", "first time here, hi", "that boss is rude", "is this 1.0?", "HE LICKED THE SCREEN", "how much life do you have", "nice dodge"];

export function startDemo(send: (ev: HuntEvent) => void, feed: (item: Omit<FeedItem, "at">, coins?: number) => void, stats: (change: Partial<Stats>) => void, saw: (users: FeedUser[]) => void) {
  let likes = 312;
  stats({ watching: 9, likes });
  const emit = (ev: HuntEvent) => {
    send(ev);
    if (ev.type !== "followers") saw([{ nickname: ev.user }]);
    if (ev.type === "like") stats({ likes: (likes += ev.count), watching: 6 + Math.floor(Math.random() * 9) });
    else if (ev.type === "comment") feed({ kind: "comment", user: ev.user, text: ev.vote ? String(ev.vote) : SAID[Math.floor(Math.random() * SAID.length)]! });
    else if (ev.type === "gift") feed({ kind: "gift", user: ev.user, text: ev.coins >= 30 ? "Doughnut" : ev.coins >= 10 ? "Friendship Necklace" : "Rose" }, ev.coins);
    else if (ev.type !== "followers") feed({ kind: ev.type, user: ev.user });
  };
  const who = () => NAMES[Math.floor(Math.random() * NAMES.length)]!;
  emit({ type: "followers", count: 1204 });
  setInterval(() => {
    const r = Math.random();
    if (r < 0.34) emit({ type: "comment", user: who(), ...(Math.random() < 0.6 ? { vote: Math.random() < 0.5 ? 1 : 2 } : {}) });
    else if (r < 0.52) emit({ type: "join", user: who() });
    else if (r < 0.7) emit({ type: "like", user: who(), count: 1 + Math.floor(Math.random() * 12) });
    else if (r < 0.73) emit({ type: "follow", user: who() });
    else if (r < 0.74) emit({ type: "share", user: who() });
    else if (r < 0.78) emit({ type: "gift", user: who(), count: 1, coins: r < 0.765 ? 1 : r < 0.776 ? 10 : 30 });
  }, 1500);
}
