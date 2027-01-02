/**
 * Reads a TikTok LIVE and hands over hunt events. Read-only: it never sends
 * anything to TikTok. It uses tiktok-live-connector, an unofficial library, so
 * this is the only file that knows about it: if TikTok breaks it, swap it here.
 */
import { RegExpMatcher, englishDataset, englishRecommendedTransformers } from "obscenity";
import type { FeedItem, HuntEvent, ReaderStatus, Stats } from "../src/tiktok/events";
import { cleanName, followerCount, giftEvent, makeLikeCounter, plain, rawName, topViewers, voteOf, watchingNow, type ChatData, type FeedUser, type GiftData, type LikeData } from "../src/tiktok/feed";

const OFFLINE_MS = 45_000;
const DROPPED_MS = 8_000;
/** OBS reloads its pages on a scene change, so a short gap is not "closed". */
const UNUSED_MS = 120_000;
/** MemberMessageAction: 3 is a subscription, not someone coming in. */
const SUBSCRIBED = 3;

export function makeNamer(blocked: readonly string[]) {
  const matcher = new RegExpMatcher({ ...englishDataset.build(), ...englishRecommendedTransformers });
  const extra = blocked.map((w) => w.trim().toLowerCase()).filter(Boolean);
  const bad = (s: string) => matcher.hasMatch(s) || extra.some((w) => s.toLowerCase().includes(w));
  return (user: FeedUser | undefined) => cleanName(rawName(user), bad);
}

export interface ReaderOptions {
  username: string;
  signKey?: string;
  name: (user: FeedUser | undefined) => string;
  emit: (ev: HuntEvent) => void;
  /** For Rawad's panel only: the real name and the comment itself. */
  feed: (item: Omit<FeedItem, "at">, coins?: number) => void;
  /** For Rawad's panel only: these people are in the LIVE right now. */
  saw: (users: (FeedUser | undefined)[]) => void;
  stats: (change: Partial<Stats>) => void;
  status: (state: ReaderStatus["state"], detail: string) => void;
  /** True while something is showing the overlay or its panels. TikTok is left alone otherwise. */
  wanted: () => boolean;
  onLive: (roomId: string) => void;
}

export function startReader({ username, signKey, name, emit, feed, saw, stats, status, wanted, onLive }: ReaderOptions) {
  let wake: () => void = () => undefined;
  const self = username.toLowerCase();
  const real = (user: FeedUser | undefined) => plain(rawName(user), 40) || "someone";
  const userOf = (raw: unknown) => (raw as { user?: FeedUser }).user;
  const run = async () => {
    if (!wanted()) {
      status("idle", "waiting for OBS to open one of its pages");
      await new Promise<void>((r) => (wake = r));
    }
    status("connecting", `connecting to @${username}`);
    let wait = OFFLINE_MS;
    try {
      const lib = await import("tiktok-live-connector");
      // No initial data: reconnecting must never replay what already happened.
      const options = { processInitialData: false, ...(signKey ? { signApiKey: signKey } : {}) };
      const live = new lib.TikTokLiveConnection(username, options as ConstructorParameters<typeof lib.TikTokLiveConnection>[1]);
      const likes = makeLikeCounter();
      let end: (why: string) => void = () => undefined;
      const ended = new Promise<string>((r) => (end = r));
      const E = lib.WebcastEvent;

      live.on(E.CHAT, (raw: unknown) => {
        const d = raw as ChatData;
        saw([d.user]);
        feed({ kind: "comment", user: real(d.user), text: plain(d.content ?? d.comment) });
        // His own comments are not shots at the monster.
        if ((d.user?.displayId ?? d.user?.uniqueId ?? "").toLowerCase() === self) return;
        const vote = voteOf(d);
        emit({ type: "comment", user: name(d.user), ...(vote ? { vote } : {}) });
      });
      live.on(E.MEMBER, (raw: unknown) => {
        const d = raw as { user?: FeedUser; action?: number };
        saw([d.user]);
        if (d.action === SUBSCRIBED) return;
        emit({ type: "join", user: name(d.user) });
        feed({ kind: "join", user: real(d.user) });
      });
      live.on(E.LIKE, (raw: unknown) => {
        const d = raw as LikeData;
        saw([d.user]);
        const count = likes(d);
        const total = Number(d.total ?? d.totalLikeCount);
        if (Number.isFinite(total) && total > 0) stats({ likes: total });
        if (count > 0) emit({ type: "like", user: name(d.user), count });
      });
      live.on(E.FOLLOW, (raw: unknown) => {
        saw([userOf(raw)]);
        emit({ type: "follow", user: name(userOf(raw)) });
        feed({ kind: "follow", user: real(userOf(raw)) });
      });
      live.on(E.SHARE, (raw: unknown) => {
        saw([userOf(raw)]);
        emit({ type: "share", user: name(userOf(raw)) });
        feed({ kind: "share", user: real(userOf(raw)) });
      });
      live.on(E.ROOM_USER, (raw: unknown) => {
        saw(topViewers(raw as Parameters<typeof topViewers>[0]));
        const watching = watchingNow(raw as { total?: string | number });
        if (watching !== null) stats({ watching });
      });
      live.on(E.GIFT, (raw: unknown) => {
        const d = raw as GiftData;
        saw([d.user]);
        const ev = giftEvent(d, name(d.user));
        if (!ev || ev.type !== "gift") return;
        emit(ev);
        const label = plain(d.gift?.name ?? d.giftDetails?.giftName, 40) || "a gift";
        feed({ kind: "gift", user: real(d.user), text: ev.count > 1 ? `${label} x${ev.count}` : label }, ev.coins);
      });
      live.on(E.STREAM_END, () => end("the LIVE ended"));
      live.on(lib.ControlEvent.DISCONNECTED, () => end("the connection dropped"));
      live.on(lib.ControlEvent.ERROR, () => undefined);

      const state = await live.connect();
      onLive(String(state.roomId));
      status("live", `reading @${username}`);
      let unused = 0;
      const watch = setInterval(() => {
        unused = wanted() ? 0 : unused + 10_000;
        if (unused >= UNUSED_MS) end("OBS closed its pages");
      }, 10_000);
      let info: unknown = (state as { roomInfo?: unknown }).roomInfo;
      if (followerCount(info) === null) info = await live.fetchRoomInfo().catch(() => null);
      const followers = followerCount(info);
      if (followers !== null) emit({ type: "followers", count: followers });

      const why = await ended;
      clearInterval(watch);
      stats({ watching: null });
      wait = why === "the LIVE ended" ? OFFLINE_MS : DROPPED_MS;
      status("offline", `${why}; trying again in ${wait / 1000} s`);
      await live.disconnect().catch(() => undefined);
    } catch (error) {
      const text = error instanceof Error ? error.message : String(error);
      const offline = /offline|not.*live|isn't online|LIVE has ended/i.test(text);
      status(offline ? "offline" : "error", `${offline ? `@${username} is not live` : text.slice(0, 160)}; trying again in ${wait / 1000} s`);
    }
    setTimeout(() => void run(), wait);
  };
  void run();
  /** Call when a page opens. */
  return () => wake();
}
