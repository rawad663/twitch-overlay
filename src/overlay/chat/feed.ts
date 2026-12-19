import { CONFIG } from "@/config/config";
import { parseEmotesTag } from "./emotes";

/**
 * The lounge's chat panel — the one place chat text reaches the screen. Pure:
 * the parser builds the parts, the panel renders them as React text (never
 * HTML), and moderation removes lines the moment Twitch says so.
 */

export type ChatPart = { kind: "text"; text: string } | { kind: "emote"; id: string; name: string };

export type ChatLine = {
  id: string;
  login: string;
  user: string;
  color: string;
  parts: ChatPart[];
  action: boolean;
  /** `set/version` names; the panel looks the images up */
  badges: string[];
};

export type FeedAction =
  | { type: "add"; line: ChatLine }
  /** CLEARMSG has a message id; CLEARCHAT a login (timeout / ban) or nothing (/clear) */
  | { type: "clear"; login: string | null; msgId: string | null };

/** Same set parse.ts strips from commands: repeat-message markers some clients append. */
const INVISIBLE = /[\u{E0000}\u034F\u200B-\u200D\u2060\uFEFF]/gu;
/** Twitch emote ids are numeric or `emotesv2_<hex>`; anything else never reaches a URL. */
const EMOTE_ID = /^[A-Za-z0-9_]+$/;

/**
 * Split a PRIVMSG body into text and emotes using Twitch's `emotes` tag.
 * `body` must be untrimmed — the tag's indexes are UTF-16 offsets into it.
 */
export function chatParts(body: string, emotesTag: string): ChatPart[] {
  const spans = parseEmotesTag(emotesTag)
    .filter((s) => EMOTE_ID.test(s.id) && s.end < body.length)
    .sort((a, b) => a.start - b.start);
  const parts: ChatPart[] = [];
  const text = (t: string) => {
    const clean = t.replace(INVISIBLE, "");
    if (clean) parts.push({ kind: "text", text: clean });
  };
  let at = 0;
  for (const s of spans) {
    if (s.start < at) continue; // overlapping ranges in a malformed tag
    text(body.slice(at, s.start));
    parts.push({ kind: "emote", id: s.id, name: body.slice(s.start, s.end + 1) });
    at = s.end + 1;
  }
  text(body.slice(at));
  // drop the edges' whitespace without touching the offsets above
  const first = parts[0];
  if (first?.kind === "text") first.text = first.text.trimStart();
  const last = parts[parts.length - 1];
  if (last?.kind === "text") last.text = last.text.trimEnd();
  return parts.filter((p) => p.kind === "emote" || p.text);
}

/**
 * A chatter's own colour, lifted toward cream when it would vanish into the
 * night sky (plenty of people pick #0000FF). No colour set gets rune.
 */
export function readableColor(hex: string): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return "#A97BFF";
  const n = parseInt(m[1]!, 16);
  const rgb = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  const lum = (0.2126 * rgb[0]! + 0.7152 * rgb[1]! + 0.0722 * rgb[2]!) / 255;
  if (lum >= 0.35) return `#${m[1]!.toUpperCase()}`;
  const cream = [243, 238, 228];
  const t = Math.min(0.75, (0.35 - lum) / 0.35 + 0.2);
  const mix = rgb.map((c, i) => Math.round(c + (cream[i]! - c) * t));
  return `#${mix.map((c) => c.toString(16).padStart(2, "0")).join("").toUpperCase()}`;
}

/** Chat bots talk to chat, not to the room on screen. */
export function showInFeed(login: string, parts: readonly ChatPart[]): boolean {
  return parts.length > 0 && !CONFIG.chatHide.includes(login.toLowerCase());
}

export function feedReduce(lines: readonly ChatLine[], action: FeedAction, max = CONFIG.chatLines): ChatLine[] {
  if (action.type === "add") {
    const next = [...lines.filter((l) => l.id !== action.line.id), action.line];
    return next.length > max ? next.slice(next.length - max) : next;
  }
  const { login, msgId } = action;
  if (msgId) return lines.filter((l) => l.id !== msgId);
  if (login) return lines.filter((l) => l.login !== login.toLowerCase());
  return [];
}
