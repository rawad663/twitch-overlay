/**
 * TikTok's messages turned into hunt events. Pure, so it can be tested without
 * a LIVE. The field names come from tiktok-live-proto v3, with the older names
 * as a fallback: the feed is unofficial and changes without notice.
 *
 * Adapted from Huntfall's bridge, which has read real LIVEs.
 */
import type { HuntEvent } from "./events";

export interface FeedUser {
  nickname?: string;
  displayId?: string;
  uniqueId?: string;
}
export interface ChatData {
  user?: FeedUser;
  content?: string;
  comment?: string;
}
export interface LikeData {
  user?: FeedUser;
  count?: number;
  likeCount?: number;
  total?: string | number;
  totalLikeCount?: string | number;
}
export interface GiftData {
  user?: FeedUser;
  repeatCount?: number;
  repeatEnd?: boolean | number;
  gift?: { type?: number; name?: string; diamondCount?: number };
  giftDetails?: { giftType?: number; giftName?: string; diamondCount?: number };
}

const MAX_NAME = 16;

/** Control characters, zero-width characters and text-direction overrides. */
const INVISIBLE = /[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g;

/**
 * A name safe to show big on stream. `isBad` is the word filter; a name that
 * fails it, or that advertises a link, becomes "A viewer".
 */
export function cleanName(raw: string | undefined, isBad: (s: string) => boolean): string {
  const name = (raw ?? "").replace(INVISIBLE, "").replace(/\s+/g, " ").trim();
  if (!name || isBad(name) || /https?:|www\.|\.(com|net|gg|tv|io|ru|xyz)\b/i.test(name)) return "A viewer";
  const letters = Array.from(name);
  return letters.length > MAX_NAME ? `${letters.slice(0, MAX_NAME - 1).join("")}…` : name;
}

export function rawName(user: FeedUser | undefined): string {
  return user?.nickname?.trim() || user?.displayId?.trim() || user?.uniqueId?.trim() || "";
}

/** Any text for the feed panel: no invisible characters, and not endless. */
export function plain(raw: string | undefined, max = 200): string {
  return (raw ?? "").replace(INVISIBLE, "").trim().slice(0, max);
}

/** How many are watching now, or null when TikTok sent nothing usable. */
export function watchingNow(data: { total?: string | number }): number | null {
  const n = Number(data.total);
  return data.total === undefined || data.total === "" || !Number.isFinite(n) || n < 0 ? null : Math.floor(n);
}

/** The people TikTok itself lists as in the LIVE: its top viewers, sent along with the count. */
export function topViewers(data: { ranks?: { user?: FeedUser }[]; ranksList?: { user?: FeedUser }[] }): (FeedUser | undefined)[] {
  return (data.ranks ?? data.ranksList ?? []).map((r) => r.user);
}

/** A comment that is only "1" or "2" (or "!1", "!2" like on Twitch) is a vote. The rest of the text is dropped here. */
export function voteOf(data: ChatData): 1 | 2 | undefined {
  const text = (data.content ?? data.comment ?? "").trim();
  if (text === "1" || text === "!1") return 1;
  if (text === "2" || text === "!2") return 2;
  return undefined;
}

/** A streak of the same gift reports again and again; only its last message counts. */
export function giftEvent(data: GiftData, user: string): HuntEvent | null {
  const streak = (data.gift?.type ?? data.giftDetails?.giftType) === 1;
  if (streak && !data.repeatEnd) return null;
  const count = Math.max(1, Math.floor(data.repeatCount ?? 1));
  return { type: "gift", user, count, coins: count * Math.max(0, data.gift?.diamondCount ?? data.giftDetails?.diamondCount ?? 0) };
}

/** TikTok skips like batches on busy streams, so the jump in the running total is used when it is there. */
export function makeLikeCounter(): (data: LikeData) => number {
  let last: number | null = null;
  return (data) => {
    const batch = Math.max(0, Math.floor(data.count ?? data.likeCount ?? 0));
    const total = Number(data.total ?? data.totalLikeCount);
    if (!Number.isFinite(total) || total <= 0) return batch;
    const jump = last === null ? batch : total - last;
    last = Math.max(last ?? 0, total);
    return jump > 0 && jump < 50_000 ? jump : batch;
  };
}

/** The channel's follower count from the LIVE's room info, wherever this version of the feed keeps it. */
export function followerCount(roomInfo: unknown): number | null {
  const dig = (o: unknown, k: string): unknown => (o && typeof o === "object" ? (o as Record<string, unknown>)[k] : undefined);
  const data = dig(roomInfo, "data") ?? roomInfo;
  const info = dig(dig(data, "owner"), "follow_info") ?? dig(dig(data, "owner"), "followInfo");
  const n = Number(dig(info, "follower_count") ?? dig(info, "followerCount"));
  return Number.isFinite(n) && n > 0 ? n : null;
}
