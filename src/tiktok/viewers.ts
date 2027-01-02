/**
 * Who is in the LIVE, for Rawad's feed panel. TikTok says when someone comes
 * in but never when they leave, and names only its top viewers, so this is
 * everyone seen lately, cut to TikTok's own count. Pure; real names, so the
 * result goes to the panel and nowhere else.
 */
import { plain, rawName, type FeedUser } from "./feed";

/** A silent viewer TikTok never names again is taken as gone after this. */
const GONE_MS = 30 * 60_000;

export function makeViewers(host: string) {
  const self = host.toLowerCase();
  const seen = new Map<string, { name: string; last: number }>();
  return {
    saw(users: readonly (FeedUser | undefined)[], now: number) {
      for (const user of users) {
        const name = plain(rawName(user), 40);
        const key = (user?.displayId || user?.uniqueId || name).toLowerCase();
        if (!name || key === self) continue;
        // Setting an existing key keeps its place, so names don't shuffle while being read.
        seen.set(key, { name, last: now });
      }
    },
    /** Newest arrival first. `watching` is TikTok's count, or null when it hasn't said. */
    names(now: number, watching: number | null): string[] {
      for (const [key, v] of seen) if (now - v.last > GONE_MS) seen.delete(key);
      const here = [...seen.values()];
      if (watching === null || here.length <= watching) return here.map((v) => v.name).reverse();
      // More names than people: whoever has been silent longest has left.
      const kept = new Set([...here].reverse().sort((a, b) => b.last - a.last).slice(0, watching));
      return here.filter((v) => kept.has(v)).map((v) => v.name).reverse();
    },
    clear: () => seen.clear(),
  };
}
