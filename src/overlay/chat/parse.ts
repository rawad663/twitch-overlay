import { CONFIG } from "@/config/config";
import { extractBalloons, type BalloonGlyph } from "./emotes";
import { chatParts, readableColor, type ChatPart } from "./feed";
import { badgeKeys } from "./badges";

export type ChatMessage = {
  kind: "chat";
  /** Twitch's message id — identical in every source, so it keys cross-source claims and threaded replies */
  id: string;
  bits: number;
  login: string;
  user: string;
  msg: string;
  mod: boolean;
  /** subscribed (founders included) — subs can !clip over gameplay */
  sub: boolean;
  glyphs: BalloonGlyph[];
  /** chat-panel colour, already lifted for a dark sky */
  color: string;
  /** the body as text + emotes, for the lounge chat panel */
  parts: ChatPart[];
  /** a /me line */
  action: boolean;
  /** `set/version` names from the badges tag, for the lounge chat panel */
  badges: string[];
};

export type NoticeMessage = {
  kind: "notice";
  id: string;
  user: string;
  tags: Record<string, string>;
};

/** A mod removed chat: CLEARMSG (one message) or CLEARCHAT (one user, or everyone). */
export type ClearMessage = {
  kind: "clear";
  login: string | null;
  msgId: string | null;
};

export type ParsedMessage = ChatMessage | NoticeMessage | ClearMessage;

/** IRCv3 tag values escape a few characters; undo that. */
const UNTAG: Record<string, string> = { s: " ", ":": ";", r: "\r", n: "\n", "\\": "\\" };

export function untag(v: string): string {
  return String(v).replace(/\\(.)/g, (_, c: string) => UNTAG[c] ?? c);
}

/* Chatterino / 7TV append U+E0000 (some clients a zero-width char) so a
   repeated line slips past Twitch's duplicate filter. Left in, a second
   `!lab` stopped matching. Only the command text is cleaned; emote offsets
   still index the raw body. */
const INVISIBLE = /[\u{E0000}͏​-‍⁠﻿]/gu;

export function parse(raw: string): ParsedMessage | null {
  const tags: Record<string, string> = {};
  let rest = raw;

  if (rest[0] === "@") {
    const sp = rest.indexOf(" ");
    for (const kv of rest.slice(1, sp).split(";")) {
      const i = kv.indexOf("=");
      tags[kv.slice(0, i)] = untag(kv.slice(i + 1));
    }
    rest = rest.slice(sp + 1);
  }

  // USERNOTICE comes from tmi.twitch.tv and often carries no trailing body
  if (/^:tmi\.twitch\.tv USERNOTICE #/.test(rest)) {
    return {
      kind: "notice",
      id: tags["msg-id"] ?? "",
      user: tags["display-name"] || tags["login"] || "someone",
      tags,
    };
  }

  // needs twitch.tv/commands, which irc.ts already requests
  const cleared = rest.match(/^:tmi\.twitch\.tv (CLEARMSG|CLEARCHAT) #[^ ]+(?: :(\S+))?/);
  if (cleared) {
    return cleared[1] === "CLEARMSG"
      ? { kind: "clear", login: tags["login"] || null, msgId: tags["target-msg-id"] || null }
      : { kind: "clear", login: cleared[2]?.toLowerCase() || null, msgId: null };
  }

  const m = rest.match(/^:([^!]+)![^ ]+ PRIVMSG #[^ ]+ :([\s\S]*)$/);
  if (!m) return null;

  const badges = tags["badges"] ?? "";
  // Twitch emote indexes are UTF-16 offsets into this untrimmed body.
  const body = m[2]!.replace(/[\u0001\r\n]/g, "");
  return {
    kind: "chat",
    id: tags["id"] ?? "",
    bits: parseInt(tags["bits"] ?? "", 10) || 0,
    login: m[1]!,
    user: tags["display-name"] || m[1]!,
    msg: body.replace(INVISIBLE, "").trim(),
    mod: tags["mod"] === "1" || /broadcaster|moderator/.test(badges),
    sub: tags["subscriber"] === "1" || /(^|,)(subscriber|founder)\//.test(badges),
    glyphs: extractBalloons(body, tags["emotes"] ?? "", CONFIG.balloonPerMessage),
    color: readableColor(tags["color"] ?? ""),
    badges: badgeKeys(badges),
    ...feedBody(m[2]!, tags["emotes"] ?? ""),
  };
}

/**
 * /me arrives wrapped as \u0001ACTION …\u0001, and Twitch indexes its emotes
 * from the inner text, so the wrapper comes off before the split.
 */
function feedBody(raw: string, emotes: string): { parts: ChatPart[]; action: boolean } {
  const me = /^\u0001ACTION ([\s\S]*?)\u0001?$/.exec(raw);
  const body = (me ? me[1]! : raw).replace(/[\r\n]/g, "");
  return { parts: chatParts(body, emotes), action: !!me };
}
