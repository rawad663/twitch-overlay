"use client";

import { useEffect, useMemo, useState } from "react";
import { CONFIG } from "@/config/config";
import { FALLBACK_BADGES, type BadgeMap } from "../chat/badges";
import { fetchChatBadges, type Auth } from "../twitch/helix";

/* One fetch per token for the life of the page: badge art changes rarely, and
   OBS re-showing a source must not refetch. A failure isn't cached. */
const cache = new Map<string, Promise<BadgeMap>>();

function load(auth: Auth): Promise<BadgeMap> {
  const key = `${auth.clientId}:${auth.token}`;
  let p = cache.get(key);
  if (!p) {
    p = fetchChatBadges(auth, CONFIG.channel).then((map) => {
      if (!Object.keys(map).length) cache.delete(key);
      return map;
    });
    cache.set(key, p);
  }
  return p;
}

/**
 * Badge images for the lounge chat panel: the built-in fallbacks at once, then
 * the full global + channel set when a Twitch sign-in is saved. Only the
 * lounge asks — `enabled` is false everywhere else, so nothing is fetched.
 */
export function useChatBadges(auth: Auth, enabled: boolean): BadgeMap {
  const [fetched, setFetched] = useState<{ key: string; map: BadgeMap } | null>(null);
  const { token, clientId } = auth;
  const key = enabled && token && clientId ? `${clientId}:${token}` : "";

  useEffect(() => {
    if (!key) return;
    let live = true;
    void load({ token, clientId }).then((map) => {
      if (live) setFetched({ key, map });
    });
    return () => {
      live = false;
    };
  }, [key, token, clientId]);

  // a stale map from a token that was removed doesn't linger
  const map = fetched && fetched.key === key ? fetched.map : null;
  return useMemo(() => (map ? { ...FALLBACK_BADGES, ...map } : FALLBACK_BADGES), [map]);
}
