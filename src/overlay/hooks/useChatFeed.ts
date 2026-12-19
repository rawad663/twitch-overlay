"use client";

import { useCallback, useReducer, useRef } from "react";
import { feedReduce, showInFeed, type ChatLine, type FeedAction } from "../chat/feed";
import type { ParsedMessage } from "../chat/parse";

/**
 * The lounge chat panel's lines. `take` is stable, so the IRC effect can hold
 * it without reconnecting; it re-renders once per chat line, never per frame.
 */
export function useChatFeed() {
  const [lines, dispatch] = useReducer(
    (cur: ChatLine[], action: FeedAction) => feedReduce(cur, action),
    [],
  );
  const seq = useRef(0);

  const take = useCallback((m: ParsedMessage) => {
    if (m.kind === "clear") {
      dispatch({ type: "clear", login: m.login, msgId: m.msgId });
      return;
    }
    if (m.kind !== "chat" || !showInFeed(m.login, m.parts)) return;
    dispatch({
      type: "add",
      line: {
        // real lines carry Twitch's id, which CLEARMSG targets; the fallback only keys React
        id: m.id || `local-${++seq.current}`,
        login: m.login.toLowerCase(),
        user: m.user,
        color: m.color,
        parts: m.parts,
        action: m.action,
        badges: m.badges,
      },
    });
  }, []);

  return { lines, take };
}
