/**
 * What travels between the local reader (tiktok/server.ts), the hunt page and
 * its control page. Viewer names are already cleaned when they get here, and
 * a comment's text never reaches the hunt page: only the fact of it, and a 1 or
 * 2 vote. The text goes to Rawad's own feed panel alone (`FeedItem`).
 */
export type HuntEvent =
  | { type: "join"; user: string }
  | { type: "comment"; user: string; vote?: 1 | 2 }
  | { type: "like"; user: string; count: number }
  | { type: "follow"; user: string }
  | { type: "share"; user: string }
  /** `coins` is the whole gift: a streak of ten Roses is 10. 0 when TikTok did not say. */
  | { type: "gift"; user: string; count: number; coins: number }
  | { type: "followers"; count: number };

export type Command =
  | { cmd: "bet" }
  | { cmd: "result"; lived: boolean }
  | { cmd: "curse" }
  | { cmd: "boss" }
  | { cmd: "kill" }
  | { cmd: "ask"; kind?: "follow" | "share" }
  /** Fills the moon, which turns Boba evil. */
  | { cmd: "moon" }
  | { cmd: "portal" }
  | { cmd: "taunt"; act?: string }
  | { cmd: "quiet"; on: boolean }
  /** Sent by the reader when a different LIVE starts. */
  | { cmd: "newlive" };

/** Kept by the reader so a page reload, or a LIVE Studio scene change, loses nothing. */
export interface Snapshot {
  moon: number;
  /** Which twin is out. Missing in snapshots from before 2026-12-28. */
  evil?: boolean;
  stars: string[];
  kills: number;
  hitsToday: number;
  lastKill: string;
  /** Seconds of stream since the last boss. */
  sinceBoss: number;
}

export interface Settings {
  /** The line under the channel name on the Twitch portal. */
  portalLine: string;
}

/** One line in Rawad's feed panel. `text` is what the viewer wrote, or the gift. */
export interface FeedItem {
  kind: "comment" | "join" | "follow" | "share" | "gift";
  user: string;
  text?: string;
  /** Milliseconds since 1970. */
  at: number;
}

/** The LIVE's numbers. Null is "TikTok hasn't said yet", never zero. */
export interface Stats {
  watching: number | null;
  likes: number | null;
  followers: number | null;
  newFollows: number;
  comments: number;
  gifts: number;
  coins: number;
}

export interface ReaderStatus {
  state: "off" | "idle" | "connecting" | "live" | "offline" | "error" | "demo";
  detail: string;
  pages: number;
}

export type Wire =
  | { t: "hello"; role: "hunt" | "control" | "feed" }
  | { t: "feed"; items: FeedItem[] }
  | { t: "clear" }
  | { t: "stats"; stats: Stats }
  /** Real names, for the feed panel only. */
  | { t: "viewers"; names: string[] }
  | { t: "event"; ev: HuntEvent }
  | { t: "command"; c: Command }
  | { t: "settings"; settings: Settings }
  | { t: "snapshot"; snapshot: Snapshot }
  | { t: "status"; status: ReaderStatus };

export const DEFAULT_SETTINGS: Settings = {
  portalLine: "Type !tiktok in chat so I know it's you",
};

/** Seconds into the reaction when a gift of 10 coins or more reaches him. */
export const GIFT_LANDS = 1.6;
