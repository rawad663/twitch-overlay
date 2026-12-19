"use client";

import { badgeFor, type BadgeMap } from "../chat/badges";
import type { ChatLine } from "../chat/feed";
import s from "../overlay.module.css";

/**
 * Live chat in the right column of the lounge and away scenes. Everything renders as React text —
 * chat never goes near innerHTML — and emote ids were checked by the parser
 * before they reach a URL. Held down while a clip plays over the same spot.
 */
export function ChatPanel({
  lines,
  badges,
  hushed,
  away,
}: {
  lines: readonly ChatLine[];
  badges: BadgeMap;
  hushed: boolean;
  /** the away scene's column (AWAY_CHAT) rather than the lounge's */
  away: boolean;
}) {
  return (
    <div className={`${s.chatPanel} ${away ? s.awayChat : ""} ${hushed ? s.hushed : ""}`}>
      <div className={s.chatHead}>Live chat</div>
      <div className={s.chatLines}>
        {lines.map((l) => (
          <div key={l.id} className={`${s.chatLine} ${l.action ? s.chatAction : ""}`}>
            {l.badges.map((k) => {
              const b = badgeFor(badges, k);
              return b ? (
                // eslint-disable-next-line @next/next/no-img-element -- static export, Twitch badge CDN
                <img key={k} className={s.chatBadge} src={b.url} alt={b.title} />
              ) : null;
            })}
            <span className={s.chatUser} style={{ color: l.color }}>
              {l.user}
            </span>
            {l.action ? " " : <span className={s.chatColon}>: </span>}
            <span style={l.action ? { color: l.color } : undefined}>
              {l.parts.map((p, i) =>
                p.kind === "text" ? (
                  <span key={i}>{p.text}</span>
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element -- static export, remote emote CDN
                  <img
                    key={i}
                    className={s.chatEmote}
                    src={`https://static-cdn.jtvnw.net/emoticons/v2/${p.id}/default/dark/2.0`}
                    alt={p.name}
                  />
                ),
              )}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
